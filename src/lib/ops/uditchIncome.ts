// Pendapatan U-Ditch → saldo Lina (invoice IBN → Buku Kas IBN, lihat syncIbnIncome) (keputusan pemilik 28/11: "jika revenue U-Ditch bertambah, saldo Lina ikut bertambah").
// Pembayaran Invoice U-Ditch (PT. Istana Block · U-Ditch, issuer "ud") otomatis tercatat di Operational U-Ditch sebagai
// uang masuk M03 (Penjualan U-Ditch & Produk) di TF Lina, atau Cash Lina bila dibayar tunai. Satu baris per pembayaran
// (source_key "invoice:<id>", lalu "invoice:<id>:2", …), diperbarui saat pembayaran diubah, dihapus bila pembayaran dihapus / invoice dibatalkan /
// invoice dihapus. U-Ditch terpisah dari keuangan IB: tidak ada jurnal di buku besar IB. Padanan syncUditchIncome app lama.
import { eq, like, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { invoiceTotals, paymentsOf, wibDay, type InvoiceLine } from "@/lib/erp/salesInvoice";
import { IBN_INVOICE_AKUN } from "@/lib/ops/ibnCash";

type Db = Awaited<ReturnType<typeof getDb>>;

export const UDITCH_AUTO_BY = "Otomatis (invoice)";
/** Tunai → Cash Lina; selain itu (transfer, lainnya) → TF Lina. */
export const isCashPayment = (method: string | null | undefined) => /tunai|cash/i.test(method ?? "");

/** Invoice IBN (sejak 01/12/2026 IBN dipisah dari U-Ditch): pembayaran → Buku Kas IBN, akun 4-104. */
async function syncIbnIncome(db: Db, invoiceId: string, inv: Awaited<ReturnType<Db["query"]["salesInvoices"]["findFirst"]>>) {
  const key = `invoice:${invoiceId}`;
  const existing = await db.query.ibnCash.findFirst({ where: eq(schema.ibnCash.sourceKey, key) });
  const paid = inv && inv.issuer === "ibn" && inv.status !== "batal" ? Math.round(inv.paidAmount ?? 0) : 0;
  if (!inv || paid <= 0 || !inv.paidAt) {
    if (existing) await db.delete(schema.ibnCash).where(eq(schema.ibnCash.id, existing.id));
    return;
  }
  const items = inv.items as unknown as InvoiceLine[];
  const { grandTotal } = invoiceTotals(items, inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
  const what = items.map((i) => `${i.name} ${Number(i.quantity).toLocaleString("id-ID")} ${i.unit}`).join(", ");
  const values = {
    entryDate: wibDay(inv.paidAt), account: "kas_ibn", direction: "masuk", akun: IBN_INVOICE_AKUN,
    item: `${paid >= grandTotal ? "Pelunasan" : "DP"} invoice ${inv.number} — ${what}`.slice(0, 300),
    party: inv.customerName, total: paid, pic: "Lina",
    note: [`Otomatis dari pembayaran invoice ${inv.number}`, inv.paymentMethod].filter(Boolean).join(" · "),
    updatedByName: UDITCH_AUTO_BY, updatedAt: new Date(),
  };
  if (existing) await db.update(schema.ibnCash).set(values).where(eq(schema.ibnCash.id, existing.id));
  else await db.insert(schema.ibnCash).values({ ...values, sourceKey: key, sort: 9999, createdByName: UDITCH_AUTO_BY });
}

export async function syncUditchIncome(db: Db, invoiceId: string) {
  const key = `invoice:${invoiceId}`;
  // Satu baris per pembayaran (DP bertahap): pembayaran ke-1 memakai kunci lama "invoice:<id>", berikutnya "invoice:<id>:<n>",
  // supaya rekening (tunai → Cash Lina, transfer → TF Lina) dan tanggal ikut tiap pembayaran, bukan pembayaran terakhir saja.
  const [inv, existingRows] = await Promise.all([
    db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, invoiceId) }),
    db.query.uditchEntries.findMany({ where: or(eq(schema.uditchEntries.sourceKey, key), like(schema.uditchEntries.sourceKey, `${key}:%`)) }),
  ]);
  const existingBy = new Map(existingRows.map((r) => [r.sourceKey, r]));
  const dropRest = async (keep: Set<string>) => {
    for (const r of existingRows) if (!keep.has(r.sourceKey ?? "")) await db.delete(schema.uditchEntries).where(eq(schema.uditchEntries.id, r.id));
  };
  if (inv?.issuer === "ibn" || (!inv && (await db.query.ibnCash.findFirst({ where: eq(schema.ibnCash.sourceKey, key) })))) {
    await dropRest(new Set());
    return syncIbnIncome(db, invoiceId, inv);
  }
  const payments = inv && inv.issuer === "ud" && inv.status !== "batal" ? paymentsOf(inv).filter((p) => Math.round(p.amount) > 0) : [];
  if (!inv || !payments.length) return dropRest(new Set());
  const items = inv.items as unknown as InvoiceLine[];
  const { grandTotal } = invoiceTotals(items, inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
  const what = items.map((i) => `${i.name} ${Number(i.quantity).toLocaleString("id-ID")} ${i.unit}`).join(", ");
  const keep = new Set<string>();
  let running = 0;
  for (const [n, p] of payments.entries()) {
    const rowKey = n === 0 ? key : `${key}:${n + 1}`;
    const amount = Math.round(p.amount);
    running += amount;
    const day = wibDay(new Date(p.paidAt));
    const existing = existingBy.get(rowKey);
    // Pembayaran sebelum 19/11/2026 sudah dicatat manual oleh Lina (impor Excel) → tidak dibuat otomatis agar tidak dobel.
    if (!existing && day < "2026-11-19") continue;
    keep.add(rowKey);
    const cash = isCashPayment(p.method);
    const label = running >= grandTotal ? "Pelunasan" : payments.length > 1 ? `DP ${n + 1}` : "DP";
    const values = {
      entryDate: day,
      account: cash ? "cash_lina" : "tf_lina",
      direction: "masuk",
      item: `${label} invoice ${inv.number} — ${what}`.slice(0, 300),
      party: inv.customerName,
      total: amount,
      category: "M03",
      note: [`Otomatis dari pembayaran ${n + 1} invoice ${inv.number}`, p.method].filter(Boolean).join(" · "),
      pic: cash ? null : "Lina",
      updatedByName: UDITCH_AUTO_BY,
    };
    if (existing) await db.update(schema.uditchEntries).set(values).where(eq(schema.uditchEntries.id, existing.id));
    else await db.insert(schema.uditchEntries).values({ ...values, sourceKey: rowKey, createdByName: UDITCH_AUTO_BY });
  }
  await dropRest(keep);
}
