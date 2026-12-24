// Pending Order (keputusan pemilik 09/12/2026): seperti layar pesanan dapur (KOT) — invoice yang sudah ada DP / pembayaran
// tetapi barangnya belum semua selesai dikirim. Keluar otomatis bila semua barang sudah dibuat surat jalan & terkirim,
// atau ditandai kantor "Orderan selesai" (untuk invoice lama yang sebenarnya sudah beres).
import { and, eq, gt, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import { schema } from "@/db";
import type { DB } from "@/lib/erp/server";
import { invoiceTotals, discountOf, type InvoiceLine } from "@/lib/erp/salesInvoice";

type Shipment = { deliveryId?: string; deliveryNumber?: string; poNumber?: string; date?: string; items?: { index: number; quantity: number }[] };

const isService = (name: string) => /^jasa\b|ongkir|ongkos|^charge\b/i.test(name.trim()); // sama dengan isServiceName (lib/erp/services)

export async function listPendingOrders(db: DB) {
  // Permintaan pemilik 09/12: invoice yang sudah punya surat jalan / penugasan dianggap selesai. Selain surat jalan dari invoice,
  // dicocokkan juga surat jalan terpisah dari nama pelanggan (tanggal ≤7 hari sebelum invoice atau sesudahnya).
  const norm = (name: string | null | undefined) => (name ?? "").toLowerCase().replace(/\s+/g, " ").trim();
  const docs = await db.select({ name: schema.contacts.name, date: schema.deliveries.date }).from(schema.deliveries)
    .innerJoin(schema.orders, eq(schema.orders.id, schema.deliveries.orderId)).innerJoin(schema.contacts, eq(schema.contacts.id, schema.orders.contactId))
    .where(ne(schema.deliveries.status, "batal"));
  const docsByName = new Map<string, string[]>();
  for (const doc of docs) { const key = norm(doc.name); if (!key) continue; (docsByName.get(key) ?? docsByName.set(key, []).get(key)!).push(doc.date); }
  const ymd = (d: Date) => new Date(d.getTime() + 7 * 3600 * 1000 - 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const hasSeparateDoc = (name: string, invoiceDate: Date) => (docsByName.get(norm(name)) ?? []).some((date) => date >= ymd(invoiceDate));
  const rows = await db.select().from(schema.salesInvoices)
    .where(and(ne(schema.salesInvoices.status, "batal"), ne(schema.salesInvoices.issuer, "eib"), gt(schema.salesInvoices.paidAmount, 0), isNull(schema.salesInvoices.orderDoneAt)));
  const ids = [...new Set(rows.flatMap((r) => ((r.shipments ?? []) as Shipment[]).map((s) => s.deliveryId).filter((x): x is string => !!x)))];
  const states = ids.length ? await db.select({ id: schema.deliveries.id, status: schema.deliveries.status }).from(schema.deliveries).where(inArray(schema.deliveries.id, ids)) : [];
  const stateOf = new Map(states.map((s) => [s.id, s.status]));
  const list = rows.map((inv) => {
    const items = inv.items as unknown as InvoiceLine[];
    // Surat jalan yang dihapus / dibatalkan tidak dihitung.
    const trips = ((inv.shipments ?? []) as Shipment[])
      .map((s) => ({ ...s, status: s.deliveryId ? (stateOf.get(s.deliveryId) ?? "hapus") : "terkirim" }))
      .filter((s) => s.status !== "batal" && s.status !== "hapus");
    const lines = items.map((it, index) => {
      const shipped = trips.reduce((sum, s) => sum + (s.items?.find((x) => x.index === index)?.quantity ?? 0), 0);
      const quantity = Number(it.quantity) || 0;
      return { name: String(it.name ?? ""), unit: String(it.unit ?? ""), quantity, shipped, remaining: Math.max(0, quantity - shipped) };
    }).filter((l) => !isService(l.name));
    const t = invoiceTotals(items, inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, discountOf({ discount_percent: inv.discountPercent, discount_amount: inv.discountAmount }));
    const remaining = lines.reduce((s, l) => s + l.remaining, 0);
    const onTheWay = trips.filter((s) => s.status !== "terkirim").length;
    return {
      id: inv.id, number: inv.number, issuer: inv.issuer, invoiceDate: inv.invoiceDate, customerName: inv.customerName, customerPhone: inv.customerPhone,
      paidAmount: inv.paidAmount ?? 0, paidAt: inv.paidAt, grandTotal: t.grandTotal, lines,
      trips: trips.map((s) => ({ number: s.deliveryNumber ?? s.poNumber ?? "-", status: s.status })), remaining, onTheWay,
    };
  });
  return list.filter((r) => r.lines.length && !r.trips.length && !hasSeparateDoc(r.customerName, r.invoiceDate))
    .sort((a, b) => (a.paidAt ?? a.invoiceDate).getTime() - (b.paidAt ?? b.invoiceDate).getTime());
}

export type PendingOrder = Awaited<ReturnType<typeof listPendingOrders>>[number];

/** Invoice yang ditandai selesai manual (bisa dikembalikan bila salah tekan). */
export async function listDoneOrders(db: DB) {
  const rows = await db.select({ id: schema.salesInvoices.id, number: schema.salesInvoices.number, customerName: schema.salesInvoices.customerName, at: schema.salesInvoices.orderDoneAt, by: schema.salesInvoices.orderDoneByName, note: schema.salesInvoices.orderDoneNote })
    .from(schema.salesInvoices).where(isNotNull(schema.salesInvoices.orderDoneAt));
  return rows.sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0)).slice(0, 50);
}
