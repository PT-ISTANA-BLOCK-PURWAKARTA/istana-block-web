import "server-only";
import { and, inArray, like, ne, sql } from "drizzle-orm";
import { schema } from "@/db";
import { invoiceRefs, stillOpen, type OrderLeft } from "@/lib/erp/invoiceStanding";
import type { DB } from "@/lib/erp/server";

/** Invoice sudah pernah dikirim (surat jalan yang tidak batal / tidak dihapus): persetujuan kirim tanpa DP tidak ditanya lagi. */
export async function shippedBefore(db: DB, shipments: unknown): Promise<boolean> {
  const ids = ((shipments ?? []) as { deliveryId?: string }[]).flatMap((s) => (s.deliveryId ? [s.deliveryId] : []));
  if (!ids.length) return false;
  const rows = await db.select({ id: schema.deliveries.id }).from(schema.deliveries).where(and(inArray(schema.deliveries.id, ids), ne(schema.deliveries.status, "batal"))).limit(1);
  return rows.length > 0;
}

type ShipSource = Pick<typeof schema.salesInvoices.$inferSelect, "id" | "number" | "shipments" | "orderId" | "orderPoNumber" | "orderDoneAt" | "note">;

/**
 * Invoice yang barangnya sudah dikirim / diambil: ada surat jalan (tidak batal), surat jalan manual yang menyebut nomornya,
 * ditandai "Orderan selesai", tagihan DO (barang diambil bertahap), atau salinan app kirim yang sudah punya PO di sana.
 */
export async function shippedInvoiceIds(db: DB, invs: ShipSource[]): Promise<Set<string>> {
  if (!invs.length) return new Set();
  // Lewat PO-nya, supaya surat jalan yang dibuat / diganti dari Operasional juga terhitung.
  const idsOf = (inv: ShipSource) => [inv.orderId, ...((inv.shipments ?? []) as { orderId?: string }[]).map((s) => s.orderId)].filter((x): x is string => !!x);
  const ids = [...new Set(invs.flatMap(idsOf))];
  const live = new Set<string>();
  for (let i = 0; i < ids.length; i += 90)
    for (const r of await db.selectDistinct({ id: schema.deliveries.orderId }).from(schema.deliveries).where(and(inArray(schema.deliveries.orderId, ids.slice(i, i + 90)), ne(schema.deliveries.status, "batal")))) live.add(r.id);
  const only = invs.length === 1 ? invs[0].number : "IN-";
  const notes = await db.select({ note: schema.deliveryNotes.note }).from(schema.deliveryNotes).where(like(schema.deliveryNotes.note, `%${only}%`));
  const refs = new Set(notes.flatMap((n) => invoiceRefs(n.note)));
  return new Set(invs.filter((inv) =>
    idsOf(inv).some((id) => live.has(id)) || refs.has(inv.number) || !!inv.orderDoneAt || /tagihan DO\b/i.test(inv.note ?? "") || (!inv.orderId && !!inv.orderPoNumber),
  ).map((inv) => inv.id));
}

export type InvoiceShipment = { orderId: string; id: string; number: string; date: string; status: string; driver: string | null; plate: string | null; note: string | null };

/** Pengiriman per PO untuk daftar invoice (seperti kartu invoice app kirim): surat jalannya, dan apakah masih ada barang yang belum dibuatkan surat jalan. */
export async function shipmentsByOrder(db: DB, orderIds: (string | null)[]) {
  const ids = JSON.stringify([...new Set(orderIds.filter(Boolean))]);
  const ships = new Map<string, InvoiceShipment[]>();
  const open = new Set<string>();
  if (ids === "[]") return { ships, open };
  const [rows, left] = await Promise.all([
    db.all<InvoiceShipment>(sql`
      select d.order_id orderId, d.id, d.number, d.date, d.status, dr.name driver, v.plate, d.note
      from ops_deliveries d left join ops_drivers dr on dr.id = d.driver_id left join ops_vehicles v on v.id = d.vehicle_id
      where d.order_id in (select value from json_each(${ids})) order by d.date, d.number`),
    db.all<OrderLeft>(sql`
      select o.id, o.status, coalesce(nullif(ol.description, ''), i.name, '') name,
        ol.qty - coalesce((select sum(dl.qty) from ops_delivery_lines dl join ops_deliveries d on d.id = dl.delivery_id where dl.order_line_id = ol.id and d.status <> 'batal'), 0) rest,
        exists (select 1 from ops_deliveries d where d.order_id = o.id and d.status <> 'batal' and not exists (select 1 from ops_delivery_lines dl where dl.delivery_id = d.id)) blind
      from ops_orders o left join ops_order_lines ol on ol.order_id = o.id left join fin_items i on i.id = ol.item_id
      where o.id in (select value from json_each(${ids}))`),
  ]);
  for (const r of rows) ships.set(r.orderId, [...(ships.get(r.orderId) ?? []), r]);
  for (const r of left) if (stillOpen(r)) open.add(r.id);
  return { ships, open };
}
