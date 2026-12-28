import "server-only";
import { sql } from "drizzle-orm";
import type { schema } from "@/db";
import { DELIVERY_MODE_LABEL, deliveryModeOf } from "@/lib/erp/deliveryMode";
import { shippedInvoiceIds } from "@/lib/erp/deliveryApproval";
import { kirimInvoices } from "@/lib/erp/kirimTrips";
import { kirimNoteNumber, kirimStatusLabel, shippedPerLine } from "@/lib/erp/kirimMatch";
import { remainingLines, type RemainingLine } from "@/lib/erp/invoiceStanding";
import type { InvoiceLine } from "@/lib/erp/salesInvoice";
import type { DB } from "@/lib/erp/server";
import { STATUS_LABEL } from "@/components/ops/delivery/status";
import type { DeliveryStatus } from "@/db/erp";

export type InvoiceTrip = {
  key: string; from: "web" | "kirim"; po: string; number: string; status: string; batal: boolean; load: string; who: string; date: string;
  print: string; detail?: string; edit?: string;
  /** Sopir / armada masih bisa ditugaskan (belum berangkat, dikirim sopir kita). */
  assign?: { id: string; driverId: string | null; vehicleId: string | null };
};
export type InvoiceShipping = {
  trips: InvoiceTrip[]; rest: RemainingLine[]; canShip: boolean;
  /** Sudah dikirim lewat app kirim per baris invoice; null = tidak terbaca / tidak cocok, jadi sisa tidak boleh ditebak. */
  elsewhere: number[] | null;
};

type Inv = typeof schema.salesInvoices.$inferSelect;
const qty = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 3 });

/** Rincian "Kirim ke-n" tiap invoice (surat jalan web + app kirim) dan sisa barangnya — sama dengan kartu invoice app kirim (28/12/2026). */
export async function invoiceShipping(db: DB, invs: Inv[]): Promise<Map<string, InvoiceShipping>> {
  const ordersOf = (inv: Inv) => [...new Set([...((inv.shipments ?? []) as { orderId?: string | number }[]).map((s) => s.orderId), inv.orderId].filter((x) => x != null && x !== "").map(String))];
  const ids = JSON.stringify([...new Set(invs.flatMap(ordersOf))]);
  const none: never[] = [];
  const [ships, lines, orders, kirim, other] = await Promise.all([
    ids === "[]" ? none : db.all<{ orderId: string; id: string; number: string; date: string; status: string; driverId: string | null; vehicleId: string | null; driver: string | null; plate: string | null; note: string | null; po: string; muatan: string | null }>(sql`
      select d.order_id orderId, d.id, d.number, d.date, d.status, d.driver_id driverId, d.vehicle_id vehicleId, dr.name driver, v.plate, d.note, o.number po,
        (select group_concat(replace(printf('%g', dl.qty), '.', ',') || ' ' || ol.unit || ' ' || coalesce(nullif(ol.description, ''), i.name), ', ') from ops_delivery_lines dl join ops_order_lines ol on ol.id = dl.order_line_id left join fin_items i on i.id = dl.item_id where dl.delivery_id = d.id) muatan
      from ops_deliveries d join ops_orders o on o.id = d.order_id left join ops_drivers dr on dr.id = d.driver_id left join ops_vehicles v on v.id = d.vehicle_id
      where d.order_id in (select value from json_each(${ids})) order by d.date, d.number`),
    ids === "[]" ? none : db.all<{ orderId: string; sort: number; qty: number }>(sql`
      select ol.order_id orderId, ol.sort, sum(dl.qty) qty from ops_delivery_lines dl join ops_deliveries d on d.id = dl.delivery_id join ops_order_lines ol on ol.id = dl.order_line_id
      where d.status <> 'batal' and ol.order_id in (select value from json_each(${ids})) group by ol.order_id, ol.sort`),
    ids === "[]" ? none : db.all<{ id: string; number: string; status: string }>(sql`select id, number, status from ops_orders where id in (select value from json_each(${ids}))`),
    kirimInvoices(invs),
    // Sudah dikirim dengan cara lain (surat jalan manual, tagihan DO, orderan selesai): tidak ditawari kirim lagi.
    shippedInvoiceIds(db, invs.map((i) => ({ ...i, orderId: null, shipments: [], orderPoNumber: null }))),
  ]);
  const orderBy = new Map(orders.map((o) => [String(o.id), o]));
  return new Map(invs.map((inv) => {
    const mine = ordersOf(inv);
    const items = inv.items as unknown as InvoiceLine[];
    const web = ships.filter((s) => mine.includes(String(s.orderId)));
    // PO app kirim yang sudah dipindahkan ke web beserta surat jalannya tidak dihitung dua kali.
    const moved = new Set(web.filter((s) => s.status !== "batal").map((s) => s.po));
    const k = kirim?.get(inv.id);
    const kTrips = (k?.trips ?? []).filter((t) => !moved.has(t.poNumber));
    const fromKirim = inv.issuer !== "ud" && /^(kirim_|\d+$)/.test(inv.id);
    const elsewhere = !kirim && fromKirim ? null : k ? shippedPerLine(items, k.items, kTrips.filter((t) => t.status !== "cancelled")) : items.map(() => 0);
    const sent = items.map((_, i) => lines.filter((l) => l.sort === i && mine.includes(String(l.orderId))).reduce((a, l) => a + l.qty, 0));
    const current = inv.orderId ? orderBy.get(String(inv.orderId)) : undefined;
    // Surat jalan pindahan app lama tanpa rincian barang, atau PO yang sudah tuntas: sisanya tidak bisa dihitung / tidak ada.
    const blind = web.some((s) => s.status !== "batal" && !s.muatan);
    const closed = !elsewhere || blind || current?.status === "terkirim" || current?.status === "selesai";
    const rest = closed ? [] : remainingLines(items, sent, elsewhere);
    const trips: InvoiceTrip[] = [
      ...kTrips.map((t): InvoiceTrip => ({
        key: `k${t.orderId}`, from: "kirim", po: t.poNumber, number: t.note ?? kirimNoteNumber(inv.number, t.no), status: kirimStatusLabel(t.status), batal: t.status === "cancelled",
        load: t.items.map((r) => `${qty(Number(r.quantity) || 0)} ${k!.items[r.index]?.unit ?? ""} ${k!.items[r.index]?.name ?? ""}`).join(", "),
        who: [t.driver, t.plate].filter(Boolean).join(" / "), date: t.date, print: `/akuntansi/cetak/surat-jalan-kirim/${t.orderId}`,
      })),
      ...web.map((s): InvoiceTrip => {
        const mode = deliveryModeOf(s.note);
        const live = s.status === "dijadwalkan" || s.status === "dimuat";
        return {
          key: s.id, from: "web", po: s.po, number: s.number, status: (STATUS_LABEL[s.status as DeliveryStatus] ?? s.status).toLowerCase(), batal: s.status === "batal", load: s.muatan ?? "",
          who: mode !== "kirim" ? DELIVERY_MODE_LABEL[mode] : [s.driver, s.plate].filter(Boolean).join(" / ") || (live ? "belum ditugaskan" : ""), date: s.date,
          print: `/akuntansi/cetak/surat-jalan/${s.id}`, detail: `/akuntansi/dokumen/surat-jalan/${s.id}`, edit: s.status === "batal" ? undefined : `/akuntansi/dokumen/surat-jalan/${s.id}/ubah`,
          assign: mode === "kirim" && live ? { id: s.id, driverId: s.driverId, vehicleId: s.vehicleId } : undefined,
        };
      }),
    ];
    const canShip = inv.status !== "batal" && rest.some((r) => r.left > 1e-9) && (!!inv.orderId || !other.has(inv.id));
    return [inv.id, { trips, rest: trips.some((t) => !t.batal) ? rest : [], canShip, elsewhere }];
  }));
}
