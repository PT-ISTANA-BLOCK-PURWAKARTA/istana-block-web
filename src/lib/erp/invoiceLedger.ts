import "server-only";
// Invoice (IN-IB) → buku besar PT. Istana Block (keputusan pemilik 14/12/2026):
//  - mulai invoice bertanggal 1 Desember 2026 (sebelumnya buku besar berisi impor Zahir — tidak dobel);
//  - hanya penerbit "ib" (IN-IB). U-Ditch / IBN / Ekspedisi tetap di buku kas masing-masing;
//  - hanya invoice yang sudah "jadi": ada DP / pembayaran atau barang sudah dikirim (pemilik 26/12/2026, invoiceStanding.ts);
//  - setiap invoice dibuatkan Faktur penjualan pendamping (fin_invoices, id "opsinv_<id>", nomor sama dengan invoice)
//    → jurnal Dr Piutang / Cr Penjualan (akun pendapatan barang) / Cr PPN Keluaran;
//  - setiap pembayaran (DP 1, DP 2, …, pelunasan) → Penerimaan (fin_receipts, id "opsrcv_<id>_<n>") ke rekening sesuai
//    cara bayar → jurnal Dr Kas/Bank / Cr Piutang (kelebihan → Uang muka pelanggan).
// Dokumen pendamping dibuat ulang setiap invoice disimpan / berubah status / dibayar; invoice batal / dihapus → dihapus.
// Laporan piutang, kartu piutang, Banding Zahir & Tutup Buku otomatis ikut karena memakai tabel yang sama.
import { and, eq, inArray, like, or, sql } from "drizzle-orm";
import { schema } from "@/db";
import { logActivity } from "@/lib/ops/activity";
import { shippedInvoiceIds } from "./deliveryApproval";
import { invoiceStanding } from "./invoiceStanding";
import { deleteJournalOps, getFinSettings, insertMany, journalOps, loadAccounts, revenueAccount, runBatch, UserError, type DB, type JLine } from "./server";
import { invoiceTotals, lineAmount, paymentsOf, wibDay, type InvoiceLine } from "./salesInvoice";

export const LEDGER_START = "2026-12-01";
export const mirrorInvoiceId = (opsId: string) => `opsinv_${opsId}`;
const receiptPrefix = (opsId: string) => `opsrcv_${opsId}_`;
export const isMirrorInvoice = (id: string) => id.startsWith("opsinv_");
export const isMirrorReceipt = (id: string) => id.startsWith("opsrcv_");

/** Cara bayar → kode akun kas/bank (usulan standar disetujui pemilik 14/12/2026). */
const METHOD_ACCOUNT: [RegExp, string][] = [
  [/istana block/i, "120-10"], // Bank BCA PT. Istana Block Purwakarta
  [/muhamad|abdull?ah/i, "120-30"], // Bank BCA (Kas Kecil) — dicek sebelum "hamad" (Muhamad mengandung "hamad")
  [/hamad salim|hilabi/i, "120-20"], // Bank BCA (Kas Besar)
  [/tunai|cash/i, "110-20"], // Kas Kecil
];
const DEFAULT_ACCOUNT = "110-20";

async function removeMirror(db: DB, opsId: string) {
  const invId = mirrorInvoiceId(opsId);
  const recs = await db.select({ id: schema.receipts.id }).from(schema.receipts).where(like(schema.receipts.id, `${receiptPrefix(opsId)}%`));
  await runBatch(db, [
    ...recs.flatMap((r) => [db.delete(schema.receiptAllocations).where(eq(schema.receiptAllocations.receiptId, r.id)), ...deleteJournalOps(db, "penerimaan", r.id), db.delete(schema.receipts).where(eq(schema.receipts.id, r.id))]),
    db.delete(schema.receiptAllocations).where(eq(schema.receiptAllocations.invoiceId, invId)),
    db.delete(schema.invoiceLines).where(eq(schema.invoiceLines.invoiceId, invId)),
    ...deleteJournalOps(db, "faktur", invId),
    db.delete(schema.invoices).where(eq(schema.invoices.id, invId)),
  ]);
}

/** Pelanggan buku besar untuk nama di invoice (dibuat bila belum ada). */
async function contactFor(db: DB, inv: { customerName: string; customerPhone: string | null; customerAddress: string | null }) {
  const name = inv.customerName.trim();
  const found = await db.get<{ id: string }>(sql`select id from fin_contacts where lower(trim(name)) = lower(${name}) and kind in ('pelanggan', 'keduanya') order by active desc limit 1`);
  if (found) return found.id;
  const id = `ops_cust_${crypto.randomUUID()}`;
  await db.insert(schema.contacts).values({ id, kind: "pelanggan", name, company: "", phone: inv.customerPhone ?? "", email: "", address: inv.customerAddress ?? "", npwp: "", termDays: 0, note: "Dibuat otomatis dari Invoice", active: true } as typeof schema.contacts.$inferInsert);
  return id;
}

/**
 * Samakan buku besar dengan satu invoice. Dipanggil setelah invoice disimpan, diubah statusnya, dibayar, atau dihapus.
 * Invoice di luar cakupan (bukan IB, sebelum 1/12/2026, batal, belum dibayar & belum dikirim, atau sudah dihapus) → dokumen pendampingnya dihapus.
 */
export async function syncInvoiceLedger(db: DB, opsId: string, byId: number | null) {
  const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, opsId) });
  const day = inv ? wibDay(inv.invoiceDate) : "";
  const fin = await getFinSettings(db);
  const candidate = inv && inv.issuer === "ib" && inv.status !== "batal" && day >= LEDGER_START;
  const inScope = candidate && invoiceStanding(inv, 0, (await shippedInvoiceIds(db, [inv])).has(inv.id)).state === "jadi";
  const had = await db.get<{ date: string }>(sql`select date from fin_invoices where id = ${mirrorInvoiceId(opsId)}`);
  // Periode yang sudah ditutup tidak boleh berubah diam-diam.
  for (const d of [had?.date, inScope ? day : undefined]) if (d && fin.lockDate && d <= fin.lockDate) throw new UserError(`Invoice bertanggal ${d} ada di periode buku yang sudah ditutup (s.d. ${fin.lockDate}). Buka kembali periode lewat Tutup Buku bila memang perlu.`);
  await removeMirror(db, opsId);
  if (!inv || !inScope) return;

  const acc = await loadAccounts(db);
  const items = inv.items as unknown as InvoiceLine[];
  // Sama dengan cetakan invoice: diskon per barang ada di lineAmount, diskon keseluruhan sebelum PPN.
  const t = invoiceTotals(items, inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
  const contactId = await contactFor(db, inv);
  const names = [...new Set(items.map((i) => i.name.trim().toLowerCase()))];
  const itemRows = names.length ? await db.select().from(schema.items).where(inArray(sql`lower(trim(${schema.items.name}))`, names)) : [];
  const byName = new Map(itemRows.map((i) => [i.name.trim().toLowerCase(), i]));
  const invId = mirrorInvoiceId(opsId);
  const lines = items.map((it, sort) => {
    const item = byName.get(it.name.trim().toLowerCase()) ?? null;
    const qty = Number(it.quantity) || 0, price = Math.round(Number(it.price) || 0);
    return {
      invoiceId: invId, itemId: item?.id ?? null, orderLineId: null, accountId: revenueAccount(acc, item),
      description: [it.name, it.keterangan].filter(Boolean).join(" — ").slice(0, 300), qty, unit: it.unit || item?.unit || "", price, amount: Math.round(lineAmount(it)), sort,
    };
  });
  // Pembulatan: jumlah baris disamakan dengan subtotal invoice (selisih rupiah ke baris terakhir).
  const lineSum = lines.reduce((s, l) => s + l.amount, 0);
  if (lines.length && lineSum !== t.subtotal) lines[lines.length - 1].amount += t.subtotal - lineSum;
  const subtotal = t.subtotal, discount = t.discount, tax = Math.round(t.ppn);
  const total = subtotal - discount + tax;
  const payments = paymentsOf(inv);
  const paid = Math.min(total, payments.reduce((s, p) => s + Math.round(p.amount), 0));

  const revenue = new Map<string, number>();
  for (const l of lines) revenue.set(l.accountId, (revenue.get(l.accountId) ?? 0) + l.amount);
  const jl: JLine[] = [
    { accountId: acc.sys("piutang"), debit: total, contactId, memo: inv.customerName },
    { accountId: acc.sys("potongan_penjualan"), debit: discount, contactId },
    ...[...revenue].map(([accountId, amount]) => ({ accountId, credit: amount, contactId })),
    { accountId: acc.sys("ppn_keluaran"), credit: tax, contactId },
  ];
  const ops = [
    db.insert(schema.invoices).values({
      id: invId, number: inv.number, date: day, dueDate: day, contactId, orderId: null, subtotal, discount, ongkir: 0,
      taxable: tax > 0, taxRate: tax > 0 ? inv.ppnPercent : 0, tax, total, paid, note: `Otomatis dari Invoice ${inv.number}`, void: false, createdBy: byId, extRef: `ops:${opsId}`,
    } as typeof schema.invoices.$inferInsert),
    ...insertMany(db, schema.invoiceLines, lines),
    ...journalOps(db, { number: inv.number, date: day, memo: `Invoice ${inv.number} — ${inv.customerName}`, source: "faktur", sourceId: invId, createdBy: byId, lines: jl }),
  ];

  // Pembayaran → penerimaan per baris (urut tanggal); bagian yang melebihi sisa tagihan masuk Uang muka pelanggan.
  const accByCode = new Map(acc.rows.map((a) => [a.code, a.id]));
  let left = total;
  payments.forEach((p, n) => {
    const amount = Math.round(p.amount);
    if (!(amount > 0)) return;
    const pDay = wibDay(new Date(p.paidAt)) < day ? day : wibDay(new Date(p.paidAt));
    if (fin.lockDate && pDay <= fin.lockDate) throw new UserError(`Pembayaran tanggal ${pDay} ada di periode buku yang sudah ditutup.`);
    const code = METHOD_ACCOUNT.find(([re]) => re.test(p.method ?? ""))?.[1] ?? DEFAULT_ACCOUNT;
    const accountId = accByCode.get(code);
    if (!accountId) throw new UserError(`Akun kas/bank ${code} untuk cara bayar "${p.method ?? "-"}" tidak ada.`);
    const alloc = Math.min(amount, Math.max(0, left));
    left -= alloc;
    const rid = `${receiptPrefix(opsId)}${n}`;
    const number = `${inv.number}/B${n + 1}`;
    ops.push(
      db.insert(schema.receipts).values({ id: rid, number, date: pDay, contactId, accountId, amount, memo: `Otomatis dari pembayaran ${n + 1} invoice ${inv.number}${p.method ? ` · ${p.method}` : ""}`, createdBy: byId }),
      ...(alloc > 0 ? [db.insert(schema.receiptAllocations).values({ receiptId: rid, invoiceId: invId, amount: alloc })] : []),
      ...journalOps(db, { number, date: pDay, memo: `Pembayaran ${n + 1} invoice ${inv.number} — ${inv.customerName}`, source: "penerimaan", sourceId: rid, createdBy: byId, lines: [
        { accountId, debit: amount, contactId },
        { accountId: acc.sys("piutang"), credit: alloc, contactId },
        { accountId: acc.sys("uang_muka_pelanggan"), credit: amount - alloc, contactId, memo: amount > alloc ? "Kelebihan bayar / titipan pelanggan" : "" },
      ] }),
    );
  });
  await runBatch(db, ops);
}

/**
 * Surat jalan dibuat / dibatalkan / dihapus → invoice terkait bisa menjadi "jadi" (piutang) atau kembali belum jadi.
 * Pengirimannya sendiri sudah tersimpan, jadi kendala buku (mis. periode sudah ditutup) hanya dicatat di log aktivitas.
 */
export async function syncLedgerForShipping(db: DB, ref: { orderIds?: string[]; numbers?: string[] }, me: { id: number; name: string }) {
  const found = new Map<string, string>();
  for (const id of new Set(ref.orderIds ?? [])) for (const r of await db.select({ id: schema.salesInvoices.id, number: schema.salesInvoices.number }).from(schema.salesInvoices).where(and(eq(schema.salesInvoices.issuer, "ib"), or(eq(schema.salesInvoices.orderId, id), like(schema.salesInvoices.shipments, `%${id}%`))))) found.set(r.id, r.number);
  if (ref.numbers?.length) for (const r of await db.select({ id: schema.salesInvoices.id, number: schema.salesInvoices.number }).from(schema.salesInvoices).where(and(eq(schema.salesInvoices.issuer, "ib"), inArray(schema.salesInvoices.number, ref.numbers)))) found.set(r.id, r.number);
  for (const [id, number] of found) {
    try { await syncInvoiceLedger(db, id, me.id); }
    catch (e) {
      console.error("buku besar invoice", number, e);
      await logActivity(me as Parameters<typeof logActivity>[0], { action: "keuangan.invoice.bukukan", label: "Invoice belum dibukukan", summary: `${number}: ${e instanceof UserError ? e.message : "gagal menyamakan buku besar"}` });
    }
  }
}

/** Invoice yang belum dibukukan / perlu disamakan ulang (dipakai saat impor & pengecekan). */
export async function syncAllInvoiceLedger(db: DB, byId: number | null) {
  const rows = await db.select({ id: schema.salesInvoices.id }).from(schema.salesInvoices).where(and(eq(schema.salesInvoices.issuer, "ib")));
  for (const r of rows) await syncInvoiceLedger(db, r.id, byId);
  return rows.length;
}
