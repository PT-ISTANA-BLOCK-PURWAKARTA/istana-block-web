// DO (Delivery Order) toko / material, tempo (permintaan pemilik 10/12/2026). Satu DO per toko / perusahaan / material;
// barang diambil bertahap lewat surat jalan (ops_deliveries.do_id) = log ambil barang & history. Surat jalan lama bisa dipindahkan ke DO.
import { desc, inArray, like, or, sql } from "drizzle-orm";
import { schema } from "@/db";
import type { DB } from "@/lib/erp/server";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export type DoLogEntry = { id: string; number: string; date: string; status: string; po: string; driver: string | null; plate: string | null; note: string; lines: { name: string; unit: string; qty: number }[] };

/** Log ambil barang (surat jalan) per DO, terbaru dulu. */
async function logsOf(db: DB, doIds: string[]) {
  if (!doIds.length) return new Map<string, DoLogEntry[]>();
  const rows = await db.all<{ id: string; do_id: string; number: string; date: string; status: string; po: string; driver: string | null; plate: string | null; note: string; name: string | null; unit: string | null; qty: number | null }>(sql`
    select d.id, d.do_id, d.number, d.date, d.status, o.number po, dr.name driver, v.plate, d.note, coalesce(ol.description, i.name) name, ol.unit, dl.qty
    from ops_deliveries d join ops_orders o on o.id = d.order_id left join ops_drivers dr on dr.id = d.driver_id left join ops_vehicles v on v.id = d.vehicle_id
    left join ops_delivery_lines dl on dl.delivery_id = d.id left join ops_order_lines ol on ol.id = dl.order_line_id left join fin_items i on i.id = dl.item_id
    where d.do_id in (${sql.join(doIds.map((x) => sql`${x}`), sql`, `)}) and d.status <> 'batal'
    order by d.date desc, d.number desc`);
  const out = new Map<string, DoLogEntry[]>();
  for (const r of rows) {
    const list = out.get(r.do_id) ?? out.set(r.do_id, []).get(r.do_id)!;
    let entry = list.find((x) => x.id === r.id);
    if (!entry) { entry = { id: r.id, number: r.number, date: r.date, status: r.status, po: r.po, driver: r.driver, plate: r.plate, note: r.note, lines: [] }; list.push(entry); }
    if (r.name && r.qty) entry.lines.push({ name: r.name.split(" — ")[0], unit: r.unit ?? "", qty: Number(r.qty) });
  }
  return out;
}

export async function listDeliveryOrders(db: DB, q?: string) {
  const term = q?.trim();
  const rows = await db.select().from(schema.deliveryOrders)
    .where(term ? or(like(schema.deliveryOrders.number, `%${term}%`), like(schema.deliveryOrders.customerName, `%${term}%`)) : undefined)
    .orderBy(desc(schema.deliveryOrders.doDate), desc(schema.deliveryOrders.number)).limit(500);
  const logs = await logsOf(db, rows.map((r) => r.id));
  return rows.map((r) => withProgress(r, logs.get(r.id) ?? []));
}

export async function getDeliveryOrder(db: DB, id: string) {
  const rows = await db.select().from(schema.deliveryOrders).where(inArray(schema.deliveryOrders.id, [id])).limit(1);
  if (!rows[0]) return null;
  const logs = await logsOf(db, [id]);
  return withProgress(rows[0], logs.get(id) ?? []);
}

/** Jumlah sudah diambil & sisa per barang DO (cocok dari nama barang); barang di luar DO tampil sebagai baris tambahan. */
function withProgress(row: typeof schema.deliveryOrders.$inferSelect, log: DoLogEntry[]) {
  const taken = new Map<string, { name: string; unit: string; qty: number }>();
  for (const e of log) for (const l of e.lines) {
    const k = norm(l.name);
    const prev = taken.get(k);
    taken.set(k, { name: l.name, unit: l.unit, qty: (prev?.qty ?? 0) + l.qty });
  }
  const lines = (row.items ?? []).map((it, index) => {
    const got = taken.get(norm(it.name))?.qty ?? 0;
    taken.delete(norm(it.name));
    return { index, ...it, taken: got, remaining: it.quantity > 0 ? it.quantity - got : null as number | null };
  });
  const extra = [...taken.values()].map((t) => ({ index: -1, name: t.name, unit: t.unit, quantity: 0, price: 0, itemId: undefined as string | undefined, taken: t.qty, remaining: null as number | null }));
  const all = [...lines, ...extra];
  const takenValue = all.reduce((s, l) => s + l.taken * (l.price || 0), 0);
  return { ...row, lines: all, log, takenValue };
}

export type DeliveryOrderView = NonNullable<Awaited<ReturnType<typeof getDeliveryOrder>>>;

/** Surat jalan yang belum masuk DO (untuk dipindahkan), cocok dengan nama pelanggan / nomor. */
export async function looseDeliveries(db: DB, q: string) {
  const term = `%${q.trim()}%`;
  return db.all<{ id: string; number: string; date: string; customer: string | null; items: string | null }>(sql`
    select d.id, d.number, d.date, c.name customer,
      (select group_concat(coalesce(ol.description, i.name) || ' ' || dl.qty || ' ' || ol.unit, ' · ') from ops_delivery_lines dl join ops_order_lines ol on ol.id = dl.order_line_id left join fin_items i on i.id = dl.item_id where dl.delivery_id = d.id) items
    from ops_deliveries d join ops_orders o on o.id = d.order_id left join fin_contacts c on c.id = o.contact_id
    where d.do_id is null and d.status <> 'batal' and d.number not like 'SJ-UD/%' and (coalesce(c.name, '') like ${term} or d.number like ${term})
    order by d.date desc, d.number desc limit 60`);
}
