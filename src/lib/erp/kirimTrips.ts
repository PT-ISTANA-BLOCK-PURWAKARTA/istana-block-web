import "server-only";
import { getEnv } from "@/db";
import { normName, type KirimItem, type KirimShipment } from "@/lib/erp/kirimMatch";

// Database app kirim (binding KIRIM). HANYA DIBACA: berkas ini tidak boleh menulis ke sana (dijaga tes kirimTrips).
export type KirimTrip = { orderId: number; no: number; poNumber: string; status: string | null; date: string; driver: string | null; plate: string | null; note: string | null; items: { index: number; quantity: number }[] };
export type KirimInvoice = { number: string; items: KirimItem[]; trips: KirimTrip[] };

const kirimId = (id: string) => Number(id.match(/^kirim_(\d+)$/)?.[1]) || null;
const wib = (ms: number | null) => (ms ? new Date(Number(ms) + 7 * 3600_000).toISOString().slice(0, 10) : "");
const parse = <T,>(s: string | null): T[] => { try { const v = JSON.parse(s || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };

/** Rincian "Kirim ke-n" app kirim per id invoice web (salinan: id app kirim; lainnya: nomor + nama pelanggan). null = app kirim tidak terbaca. */
export async function kirimInvoices(invs: { id: string; number: string; customerName: string }[]): Promise<Map<string, KirimInvoice> | null> {
  const out = new Map<string, KirimInvoice>();
  if (!invs.length) return out;
  try {
    const k = (await getEnv()).KIRIM;
    if (!k) return null;
    const rows = (await k.prepare("select id, number, customerName, items, shipments from invoices where number in (select value from json_each(?)) or id in (select value from json_each(?))")
      .bind(JSON.stringify(invs.map((i) => i.number)), JSON.stringify(invs.flatMap((i) => kirimId(i.id) ?? []))).all<{ id: number; number: string; customerName: string; items: string; shipments: string }>()).results;
    const found = rows.map((r) => ({ ...r, ships: parse<KirimShipment>(r.shipments) }));
    const byNumber = new Map(found.map((r) => [r.number, r])), byId = new Map(found.map((r) => [Number(r.id), r]));
    const ids = JSON.stringify([...new Set(found.flatMap((r) => r.ships.map((s) => s.orderId)))]);
    const [orders, trips, notes] = ids === "[]" ? [[], [], []] : (await k.batch([
      k.prepare("select id, status, requestedDeliveryDate d, orderDate o from orders where id in (select value from json_each(?))").bind(ids),
      k.prepare("select d.orderId, dr.name driver, v.plateNumber plate from deliveries d left join drivers dr on dr.id = d.driverId left join vehicles v on v.id = d.vehicleId where d.orderId in (select value from json_each(?)) order by d.id").bind(ids),
      k.prepare("select orderId, number, driverName, plateNumber from deliveryNotes where orderId in (select value from json_each(?))").bind(ids),
    ])).map((r) => r.results as Record<string, unknown>[]);
    const order = new Map(orders.map((r) => [Number(r.id), r]));
    const trip = new Map(trips.map((r) => [Number(r.orderId), r]));
    const note = new Map(notes.map((r) => [Number(r.orderId), r]));
    for (const inv of invs) {
      // Salinan app kirim (id kirim_<id>) dikenali dari id-nya, walau nama pelanggan / barangnya sudah diubah di sana.
      const own = kirimId(inv.id), r = own ? byId.get(own) : byNumber.get(inv.number);
      if (!r || (!own && normName(r.customerName) !== normName(inv.customerName))) continue;
      out.set(inv.id, {
        number: r.number, items: parse<KirimItem>(r.items),
        trips: r.ships.map((s, i) => {
          const o = order.get(Number(s.orderId)), t = trip.get(Number(s.orderId)), n = note.get(Number(s.orderId));
          return {
            orderId: Number(s.orderId), no: i + 1, poNumber: s.poNumber, status: (o?.status as string) ?? null, date: wib((o?.d ?? o?.o ?? null) as number | null) || String(s.createdAt ?? "").slice(0, 10),
            driver: ((t?.driver ?? n?.driverName) as string) || null, plate: ((t?.plate ?? n?.plateNumber) as string) || null, note: (n?.number as string) ?? null, items: s.items ?? [],
          };
        }),
      });
    }
    return out;
  } catch (e) {
    console.error("App kirim tidak terbaca:", e);
    return null;
  }
}

/** Satu kiriman app kirim untuk dicetak dari Keuangan. */
export async function kirimNote(orderId: number) {
  const k = (await getEnv()).KIRIM;
  if (!k || !Number.isInteger(orderId)) return null;
  const [inv, saved, order] = (await k.batch([
    k.prepare("select i.* from invoices i where exists (select 1 from json_each(i.shipments) s where json_extract(s.value, '$.orderId') = ?) limit 1").bind(orderId),
    k.prepare("select * from deliveryNotes where orderId = ? limit 1").bind(orderId),
    k.prepare("select o.status, o.notes, o.requestedDeliveryDate d, o.orderDate, a.recipientName, a.recipientPhone, a.addressText address from orders o left join customerAddresses a on a.id = o.deliveryAddressId where o.id = ?").bind(orderId),
  ])).map((r) => (r.results as Record<string, unknown>[])[0]);
  if (!inv) return null;
  const ships = parse<KirimShipment>(inv.shipments as string);
  const no = ships.findIndex((s) => Number(s.orderId) === orderId) + 1;
  return { inv, saved: saved ?? null, order: order ?? null, no, shipment: ships[no - 1], items: parse<KirimItem>(inv.items as string), date: wib((order?.d ?? order?.orderDate ?? null) as number | null) };
}
