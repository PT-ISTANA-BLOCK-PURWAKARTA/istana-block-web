"use server";

// Dokumen penjualan dari Keuangan (pindahan app.kirim): Surat Penawaran & Invoice. Operasional hanya melihat.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb, schema } from "@/db";
import { requireAnyModuleWrite, requireModuleWrite, requireSalesWrite } from "@/lib/auth";
import { can } from "@/lib/roles";
import { guard, insertMany, nextNumber, parseRows, requireDate, runBatch, UserError } from "@/lib/erp/server";
import { orderProgress } from "@/lib/erp/orders";
import { refreshOrderStatus, repostDelivery, unpostDeliveryOps } from "@/lib/erp/ops";
import { deliveryProofKeys } from "@/lib/ops/deliveries";
import { notifyDriver } from "@/lib/ops/driverNotify";
import { deleteImage } from "@/lib/media";
import { logActivity } from "@/lib/ops/activity";
import { notificationOp } from "@/lib/ops/notify";
import { findCustomerByPhone, normPhone } from "@/lib/ops/orders";
import { hidePrices } from "@/lib/ops/shared/prices";
import { isDate, parseQty, parseRupiah } from "@/lib/erp/util";
import { LAST_MANUAL_QUOTATION_SEQ as LAST_MANUAL_SEQ, quotationNumber } from "@/lib/erp/quotation";
import { EIB_BANK, invoiceNumber, invoiceTotals, issuerOf, lineAmount, LAST_MANUAL_INVOICE_SEQ, paymentsOf, type InvoiceLine, type InvoicePayment } from "@/lib/erp/salesInvoice";
import { parseSetName } from "@/lib/erp/uditchSet";
import { syncUditchIncome } from "@/lib/ops/uditchIncome";
import { LEDGER_START, syncAllInvoiceLedger, syncInvoiceLedger, syncLedgerForShipping } from "@/lib/erp/invoiceLedger";
import { isServiceName } from "@/lib/erp/services";
import { shippedBefore } from "@/lib/erp/deliveryApproval";
import { invoiceShipping } from "@/lib/erp/invoiceTrips";
import { terminRows, type InvoiceTermin } from "@/lib/erp/termin";
import { parseDeliveryMode, PICKUP_TAG, RENTAL_TAG } from "@/lib/erp/deliveryMode";

/** Pembukuan invoice: U-Ditch / IBN → buku kas Lina / Kas IBN; IN-IB → buku besar IB (mulai 1/12/2026, lihat invoiceLedger.ts). */
async function syncBooks(db: Awaited<ReturnType<typeof getDb>>, id: string, issuer: string, byId: number | null) {
  if (issuer === "ud" || issuer === "ibn") await syncUditchIncome(db, id);
  else if (issuer === "ib") await syncInvoiceLedger(db, id, byId);
}

/* ---------------- Surat penawaran ---------------- */
const wibMidnight = (day: string) => new Date(`${day}T00:00:00+07:00`);
const STATUSES = ["draft", "terkirim", "diterima", "ditolak"];

export async function saveQuotation(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireSalesWrite({ allow: ["penawaran"] });
  const res = await guard(async () => {
    const db = await getDb();
    const id = String(form.get("id") ?? "");
    const day = String(form.get("quoteDate") ?? "");
    if (!isDate(day)) throw new UserError("Isi tanggal surat.");
    const customerName = String(form.get("customerName") ?? "").trim();
    if (!customerName) throw new UserError("Isi nama pelanggan (Kepada).");
    const items = parseRows(form.get("items")).map((r) => {
      const num = (v: unknown) => { const s = String(v ?? "").replace(/\./g, "").replace(",", ".").trim(); const n = Number(s); return s && Number.isFinite(n) ? n : null; };
      return { name: String(r.name ?? "").trim(), size: String(r.size ?? "").trim() || null, note: String(r.note ?? "").trim() || null, unit: String(r.unit ?? "").trim(), price: num(r.price) ?? 0, quantity: num(r.quantity) };
    }).filter((i) => i.name);
    if (!items.length) throw new UserError("Isi minimal satu barang / pekerjaan.");
    if (items.some((i) => !(i.price > 0))) throw new UserError("Isi harga untuk setiap barang.");
    const terms = parseRows(form.get("terms")).map((t) => ({ label: String(t.label ?? "").trim(), lines: String(t.lines ?? "").split("\n").map((l) => l.trim()).filter(Boolean) })).filter((t) => t.label || t.lines.length);
    const signerId = Number(form.get("signerId")) || null;
    const signer = signerId ? await db.query.users.findFirst({ where: eq(schema.users.id, signerId) }) : undefined;
    const s = (k: string) => String(form.get(k) ?? "").trim() || null;
    const values = {
      quoteDate: wibMidnight(day), projectName: s("projectName"), projectCity: s("projectCity"), customerName, customerAddress: s("customerAddress"), customerPhone: s("customerPhone"),
      attnName: s("attnName"), attnPhone: s("attnName") ? s("attnPhone") : null,
      work: s("work"), location: s("location"), items, terms, bankName: s("bankName"), bankAccount: s("bankAccount"),
      signerId: signer?.id ?? null, signerName: s("signerName") ?? signer?.name ?? null, signerTitle: s("signerTitle"), customerSignTitle: s("customerSignTitle") ?? "PENANGGUNG JAWAB", updatedAt: new Date(),
    };
    if (id) {
      const cur = await db.query.quotations.findFirst({ where: eq(schema.quotations.id, id) });
      if (!cur) throw new UserError("Surat tidak ditemukan.");
      await db.update(schema.quotations).set({ ...values, number: quotationNumber(cur.seq, day) }).where(eq(schema.quotations.id, id));
      return { id };
    }
    const m = await db.get<{ s: number }>(sql`select coalesce(max(seq), 0) s from ops_quotations`);
    const seq = Math.max(LAST_MANUAL_SEQ, Number(m?.s ?? 0)) + 1;
    const newId = crypto.randomUUID();
    await db.insert(schema.quotations).values({ id: newId, seq, number: quotationNumber(seq, day), ...values, status: "draft", createdBy: me.id, createdByName: me.name });
    return { id: newId };
  });
  if ("error" in res) return res;
  revalidatePath("/akuntansi/dokumen/penawaran");
  redirect(`/akuntansi/dokumen/penawaran/${res.id}?ok=1`);
}

export async function setQuotationStatus(id: string, status: string): Promise<{ ok?: string; error?: string }> {
  await requireSalesWrite({ allow: ["penawaran"] });
  const res = await guard(async () => {
    if (!STATUSES.includes(status)) throw new UserError("Status tidak dikenal.");
    const db = await getDb();
    await db.update(schema.quotations).set({ status, updatedAt: new Date() }).where(eq(schema.quotations.id, id));
    return { ok: `Status: ${status}.` };
  });
  revalidatePath(`/akuntansi/dokumen/penawaran/${id}`);
  return res;
}

export async function deleteQuotation(id: string): Promise<{ ok?: string; error?: string }> {
  await requireSalesWrite({ allow: ["penawaran"] });
  const res = await guard(async () => {
    const db = await getDb();
    const q = await db.query.quotations.findFirst({ where: eq(schema.quotations.id, id) });
    if (!q) return { ok: "" };
    if (q.status !== "draft") throw new UserError("Hanya surat berstatus Draft yang bisa dihapus — ubah status bila salah.");
    await db.delete(schema.quotations).where(eq(schema.quotations.id, id));
    return { ok: "deleted" };
  });
  if ("error" in res) return res;
  redirect("/akuntansi/dokumen/penawaran");
}

/* ---------------- Invoice penjualan ---------------- */
const INVOICE_STATUSES = ["draft", "terkirim", "dp", "lunas", "batal"];
const numOf = (v: unknown) => { const t = String(v ?? "").replace(/\./g, "").replace(",", ".").trim(); const n = Number(t); return t && Number.isFinite(n) ? n : null; };
/** Halaman invoice: anak perusahaan (Ekspedisi Istana Block = angkutan, CV. Istana Bangun Nusantara = U-Ditch) di Anak Perusahaan, lainnya di Keuangan. */
const invoiceBase = (issuer: string) => (issuer === "eib" ? "/anak-usaha/invoice-angkutan" : issuer === "ud" ? "/anak-usaha/invoice-uditch" : issuer === "ibn" ? "/anak-usaha/invoice-ibn" : "/akuntansi/dokumen/invoice");

/**
 * Invoice Istana Block dibuat Keuangan. Invoice angkutan Ekspedisi Istana Block (eib) dibuat PIC Kendaraan (Cepi) atau Keuangan;
 * Invoice U-Ditch PT. Istana Block (ud) dibuat PIC U-Ditch (Lina) atau Keuangan. Masing-masing hanya menyentuh invoice bagiannya.
 */
async function invoiceEditor(issuer: string) {
  if (issuer !== "eib" && issuer !== "ud" && issuer !== "ibn") return requireSalesWrite();
  const me = await requireAnyModuleWrite("anak", "keuangan");
  if (!can(me.roles, "keuangan") && !can(me.roles, issuer === "eib" ? "ekspedisi" : "uditch"))
    throw new UserError(issuer === "eib" ? "Invoice angkutan hanya dibuat PIC Kendaraan atau Keuangan." : "Invoice U-Ditch / IBN hanya dibuat PIC U-Ditch (Lina) atau Keuangan.");
  return me;
}
async function issuerOfInvoice(id: string) {
  const db = await getDb();
  const r = await db.get<{ issuer: string }>(sql`select issuer from ops_sales_invoices where id = ${id}`);
  return r?.issuer ?? "ib";
}

export async function saveSalesInvoice(_prev: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id") ?? "");
  const issuer = id ? await issuerOfInvoice(id) : ["ib", "eib", "ud", "ibn"].includes(String(form.get("issuer"))) ? String(form.get("issuer")) : "ib";
  const res = await guard(async () => {
    const me = await invoiceEditor(issuer);
    const db = await getDb();
    const day = String(form.get("invoiceDate") ?? "");
    if (!isDate(day)) throw new UserError("Isi tanggal invoice.");
    const customerName = String(form.get("customerName") ?? "").trim();
    if (!customerName) throw new UserError("Isi nama pelanggan (Kepada).");
    let items: InvoiceLine[] = parseRows(form.get("items")).map((r) => ({
      name: String(r.name ?? "").trim(), unit: String(r.unit ?? "").trim() || "pcs", quantity: numOf(r.quantity) ?? 0, price: numOf(r.price) ?? 0,
      ...(String(r.plateNumber ?? "").trim() ? { plateNumber: String(r.plateNumber).trim() } : {}), ...(String(r.driverName ?? "").trim() ? { driverName: String(r.driverName).trim() } : {}),
      ...(String(r.cargo ?? "").trim() ? { cargo: String(r.cargo).trim() } : {}),
      ...(String(r.keterangan ?? "").trim() ? { keterangan: String(r.keterangan).trim().slice(0, 300) } : {}),
      ...((numOf(r.discount) ?? 0) > 0 ? (r.discountMode === "nominal" ? { discountAmount: numOf(r.discount)! } : { discount: Math.min(100, numOf(r.discount)!) }) : {}),
    })).filter((i) => i.name);
    if (!items.length) throw new UserError("Isi minimal satu barang / jasa.");
    if (items.some((i) => !(i.quantity > 0))) throw new UserError("Isi banyaknya untuk setiap baris.");
    // Barang yang dijual hanya dari daftar stok (keputusan pemilik 30/11/2026) — untuk invoice IB & U-Ditch. Baris lama pada invoice yang diubah tetap boleh.
    if (issuer === "ib" || issuer === "ud") {
      const stock = await db.all<{ name: string; unit: string }>(sql`select name, unit from fin_items where active = 1 and kind = 'barang_jadi' and track_stock = 1`);
      const byName = new Map(stock.map((x) => [x.name.toLowerCase(), x]));
      const old = id ? await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) }) : undefined;
      const oldNames = new Set(((old?.items ?? []) as unknown as InvoiceLine[]).map((x) => x.name.toLowerCase()));
      // "Bukan dari stok barang" / jasa (ditandai manual di form) dan Set U-Ditch (dipecah saat surat jalan) boleh.
      const manualNames = new Set(parseRows(form.get("items")).filter((r) => r.manual).map((r) => String(r.name ?? "").trim().toLowerCase()));
      const bad = items.find((x) => !byName.has(x.name.toLowerCase()) && !oldNames.has(x.name.toLowerCase()) && !manualNames.has(x.name.toLowerCase()) && !parseSetName(x.name));
      if (bad) throw new UserError(`Barang "${bad.name}" tidak ada di daftar stok — pilih dari daftar barang.`);
      items = items.map((x) => { const st = byName.get(x.name.toLowerCase()); return st ? { ...x, name: st.name, unit: x.unit || st.unit } : x; });
    }
    const s = (k: string) => String(form.get(k) ?? "").trim() || null;
    const dpMode = String(form.get("dpMode") ?? "none");
    // Invoice angkutan ditandatangani PIC Kendaraan (akun ekspedisi), invoice U-Ditch oleh PIC U-Ditch (akun uditch), bila tidak dipilih lain.
    let signerId = Number(form.get("signerId")) || null;
    if (!signerId && issuer === "eib") signerId = (await db.get<{ id: number }>(sql`select id from users where roles like '%"ekspedisi"%' order by id limit 1`))?.id ?? null;
    if (!signerId && (issuer === "ud" || issuer === "ibn")) signerId = (await db.get<{ id: number }>(sql`select id from users where roles like '%"uditch"%' order by id limit 1`))?.id ?? null;
    const signer = signerId ? await db.query.users.findFirst({ where: eq(schema.users.id, signerId) }) : undefined;
    const values = {
      invoiceDate: wibMidnight(day), quotationId: s("quotationId"), customerName, customerAddress: s("customerAddress"), customerPhone: s("customerPhone"), poNumber: s("poNumber"),
      items, ppnPercent: numOf(form.get("ppnPercent")) ?? 0,
      downPaymentPercent: dpMode === "persen" ? numOf(form.get("downPaymentPercent")) : null, downPaymentAmount: dpMode === "nominal" ? numOf(form.get("downPaymentAmount")) : null,
      ...(() => { const v = numOf(form.get("discountValue")) ?? 0; const nominal = form.get("discountMode") === "nominal"; return { discountPercent: v > 0 && !nominal ? Math.min(100, v) : null, discountAmount: v > 0 && nominal ? v : null }; })(),
      note: s("note"), bankName: issuer === "eib" ? EIB_BANK.name : s("bankName"), bankAccount: issuer === "eib" ? EIB_BANK.account : s("bankAccount"),
      driverName: s("driverName"), plate: s("plate"), route: s("route"), shipDate: s("shipDate"),
      signerId: signer?.id ?? null, signerName: s("signerName") ?? signer?.name ?? null, updatedAt: new Date(),
    };
    // Nama pelanggan baru → langsung didaftarkan sebagai pelanggan (Data Nama), bila belum ada dengan nama yang sama.
    if (form.get("registerCustomer") === "on") {
      const exists = await db.get<{ id: string }>(sql`select id from fin_contacts where active = 1 and kind <> 'pemasok' and lower(name) = ${customerName.toLowerCase()} limit 1`);
      if (!exists) await db.insert(schema.contacts).values({ id: crypto.randomUUID(), kind: "pelanggan", name: customerName, phone: normPhone(s("customerPhone") ?? ""), address: s("customerAddress") ?? "" });
    }
    // Nomor boleh diisi sendiri (mis. disamakan dengan faktur Zahir); harus unik.
    const custom = s("number")?.toUpperCase();
    if (custom) {
      const taken = await db.get<{ id: string }>(sql`select id from ops_sales_invoices where number = ${custom} limit 1`);
      if (taken && taken.id !== id) throw new UserError(`Nomor ${custom} sudah dipakai invoice lain.`);
    }
    if (id) {
      await db.update(schema.salesInvoices).set({ ...values, ...(custom ? { number: custom } : {}) }).where(eq(schema.salesInvoices.id, id));
      await syncBooks(db, id, issuer, me.id);
      await logActivity(me, { action: "keuangan.invoice.ubah", label: "Mengubah invoice", summary: custom ?? id });
      return { id };
    }
    const m = await db.get<{ s: number }>(sql`select coalesce(max(seq), 0) s from ops_sales_invoices where issuer = ${issuer} and number like ${`${issuerOf(issuer).prefix}%`}`);
    const seq = Math.max(issuer === "ib" ? LAST_MANUAL_INVOICE_SEQ : 0, Number(m?.s ?? 0)) + 1;
    const newId = crypto.randomUUID();
    const number = custom ?? invoiceNumber(seq, issuer);
    await db.insert(schema.salesInvoices).values({ id: newId, issuer, seq: custom ? 0 : seq, number, shipments: [], status: "draft", ...values, createdBy: me.id, createdByName: me.name });
    await syncBooks(db, newId, issuer, me.id);
    await logActivity(me, { action: "keuangan.invoice.buat", label: "Membuat invoice", summary: number });
    return { id: newId };
  });
  if ("error" in res) return res;
  revalidatePath(invoiceBase(issuer));
  redirect(`${invoiceBase(issuer)}/${res.id}?ok=1`);
}

export async function setSalesInvoiceStatus(id: string, status: string): Promise<{ ok?: string; error?: string }> {
  const issuer = await issuerOfInvoice(id);
  const res = await guard(async () => {
    const me = await invoiceEditor(issuer);
    if (!INVOICE_STATUSES.includes(status)) throw new UserError("Status tidak dikenal.");
    const db = await getDb();
    const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
    if (!inv) throw new UserError("Invoice tidak ditemukan.");
    const { grandTotal } = invoiceTotals(inv.items as unknown as InvoiceLine[], inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
    // Lunas lewat status = dibayar penuh; kembali ke Draft / Terkirim = catatan pembayaran dihapus.
    const paidSoFar = inv.paidAmount ?? 0;
    // Batal menghapus jurnal invoice beserta penerimaannya: uang yang sudah masuk tidak boleh hilang dari kas/bank diam-diam.
    if (status === "batal" && inv.status !== "batal" && paidSoFar > 0)
      throw new UserError(`Invoice ini sudah dibayar Rp ${Math.round(paidSoFar).toLocaleString("id-ID")}. Hapus dulu pembayarannya di "Pembayaran diterima" (bila uang dikembalikan ke pelanggan, catat pengembaliannya), baru batalkan.`);
    const payment = status === "lunas" && paidSoFar < grandTotal
      ? { paidAmount: grandTotal, paidAt: new Date(), paidByName: me.name, paymentNote: "Ditandai lunas", payments: [...paymentsOf(inv), { amount: grandTotal - paidSoFar, paidAt: new Date().toISOString(), method: inv.paymentMethod ?? null, note: "Ditandai lunas", byName: me.name }] }
      : (status === "draft" || status === "terkirim") && paidSoFar > 0
        ? { paidAmount: null, paidAt: null, paidByName: null, paymentMethod: null, paymentNote: null, payments: [] }
        : {};
    await db.update(schema.salesInvoices).set({ status, ...payment, updatedAt: new Date() }).where(eq(schema.salesInvoices.id, id));
    // U-Ditch: pendapatan ikut status (lunas → masuk saldo Lina, batal / kembali draft → dihapus).
    await syncBooks(db, id, issuer, me.id);
    await logActivity(me, { action: "keuangan.invoice.status", label: "Mengubah status invoice", summary: `${inv.number} → ${status}` });
    return { ok: "Status diubah." };
  });
  revalidatePath(`${invoiceBase(issuer)}/${id}`);
  revalidatePath(invoiceBase(issuer));
  return res;
}

/**
 * Ubah status langsung dari daftar invoice (desain disetujui 30/11/2026). Status selain Lunas = sama dengan tombol status di detail.
 * Lunas memakai tanggal dilunasi, jumlah total dibayar, dan metode → tercatat sebagai pembayaran (U-Ditch / IBN ikut saldo Lina).
 */
export async function quickInvoiceStatus(id: string, status: string, pay?: { date: string; amount: number; method: string }): Promise<{ ok?: string; error?: string }> {
  if (status !== "lunas" || !pay) return setSalesInvoiceStatus(id, status);
  const issuer = await issuerOfInvoice(id);
  const res = await guard(async () => {
    const me = await invoiceEditor(issuer);
    const db = await getDb();
    const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
    if (!inv) throw new UserError("Invoice tidak ditemukan.");
    if (inv.status === "batal") throw new UserError("Invoice batal tidak bisa ditandai lunas — ubah statusnya dulu.");
    if (!isDate(pay.date)) throw new UserError("Isi tanggal dilunasi.");
    const { grandTotal } = invoiceTotals(inv.items as unknown as InvoiceLine[], inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
    const amount = Math.round(Number(pay.amount) || 0);
    if (amount < grandTotal) throw new UserError(`Jumlah dibayar kurang dari total tagihan (Rp ${Math.round(grandTotal).toLocaleString("id-ID")}). Untuk pembayaran sebagian pilih DP lewat halaman invoice.`);
    // Pembayaran sebelumnya (DP) tetap; pelunasan = selisih ke jumlah total dibayar.
    const before = paymentsOf(inv);
    const beforeSum = before.reduce((s, r) => s + r.amount, 0);
    const method = String(pay.method ?? "").slice(0, 120) || null;
    const payments = amount > beforeSum ? [...before, { amount: amount - beforeSum, paidAt: wibMidnight(pay.date).toISOString(), method, note: "Ditandai lunas dari daftar", byName: me.name }] : before;
    await db.update(schema.salesInvoices).set({
      status: "lunas", paidAmount: Math.max(amount, beforeSum), paidAt: wibMidnight(pay.date), paymentMethod: method, payments,
      paymentNote: "Ditandai lunas dari daftar", paidByName: me.name, updatedAt: new Date(),
    }).where(eq(schema.salesInvoices.id, id));
    await syncBooks(db, id, issuer, me.id);
    await logActivity(me, { action: "keuangan.invoice.bayar", label: "Menandai invoice lunas", summary: `${inv.number} · Rp ${amount.toLocaleString("id-ID")} · ${pay.date}` });
    return { ok: `${inv.number} ditandai Lunas.` };
  });
  revalidatePath(invoiceBase(issuer));
  revalidatePath(`${invoiceBase(issuer)}/${id}`);
  return res;
}

export async function recordSalesInvoicePayment(_prev: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id") ?? "");
  const issuer = await issuerOfInvoice(id);
  const res = await guard(async () => {
    const me = await invoiceEditor(issuer);
    const db = await getDb();
    const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
    if (!inv) throw new UserError("Invoice tidak ditemukan.");
    // DP bisa beberapa kali (12/12/2026): form mengirim daftar lengkap pembayaran (JSON), menggantikan yang lama.
    let raw: { amount?: unknown; paidAt?: unknown; method?: unknown; note?: unknown; byName?: unknown }[];
    try { raw = JSON.parse(String(form.get("payments") ?? "[]")); } catch { throw new UserError("Data pembayaran tidak terbaca."); }
    if (!Array.isArray(raw) || raw.length > 50) throw new UserError("Data pembayaran tidak valid.");
    const payments: InvoicePayment[] = [];
    for (const r of raw) {
      const amt = Math.round(numOf(String(r.amount ?? "")) ?? 0);
      if (amt <= 0) continue;
      const day = String(r.paidAt ?? "");
      if (!isDate(day)) throw new UserError("Isi tanggal bayar di setiap pembayaran.");
      payments.push({ amount: amt, paidAt: wibMidnight(day).toISOString(), method: String(r.method ?? "").slice(0, 120) || null, note: String(r.note ?? "").trim().slice(0, 300) || null, byName: String(r.byName ?? "").slice(0, 120) || me.name });
    }
    payments.sort((a, b) => a.paidAt.localeCompare(b.paidAt));
    const amount = payments.reduce((s, r) => s + r.amount, 0);
    const last = payments.at(-1);
    const { grandTotal } = invoiceTotals(inv.items as unknown as InvoiceLine[], inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
    const status = amount >= grandTotal ? "lunas" : amount > 0 ? "dp" : inv.status === "dp" || inv.status === "lunas" ? "terkirim" : inv.status;
    await db.update(schema.salesInvoices).set({
      payments, paidAmount: amount || null, paidAt: last ? new Date(last.paidAt) : null, paymentMethod: last?.method ?? null,
      paymentNote: last?.note ?? null, paidByName: last ? me.name : null, status, updatedAt: new Date(),
    }).where(eq(schema.salesInvoices.id, id));
    // U-Ditch: pembayaran masuk Operational U-Ditch (M03) → saldo TF Lina / Cash Lina bertambah.
    await syncBooks(db, id, issuer, me.id);
    await logActivity(me, { action: "keuangan.invoice.bayar", label: "Mencatat pembayaran invoice", summary: `${inv.number} · Rp ${amount.toLocaleString("id-ID")}` });
    return { ok: true };
  });
  if ("error" in res) return res;
  revalidatePath(`${invoiceBase(issuer)}/${id}`);
  redirect(`${invoiceBase(issuer)}/${id}?ok=bayar`);
}

/**
 * Pengajuan pembayaran termin (20/12/2026, sama dengan app kirim): simpan / ubah satu termin. Nomor termin unik;
 * jumlah semua termin (termasuk uang muka sebagai termin 1) tidak boleh melebihi grand total. Status invoice tidak berubah.
 */
export async function saveInvoiceTermin(_prev: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id") ?? "");
  const issuer = await issuerOfInvoice(id);
  let no = 0;
  const res = await guard(async () => {
    const me = await invoiceEditor(issuer);
    const db = await getDb();
    const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
    if (!inv) throw new UserError("Invoice tidak ditemukan.");
    if (inv.status === "batal") throw new UserError("Invoice batal tidak bisa diajukan termin.");
    no = Number(form.get("no"));
    const original = Number(form.get("original") ?? 0) || null;
    if (!Number.isInteger(no) || no < 1 || no > 20) throw new UserError("Isi nomor termin 1–20.");
    const day = String(form.get("requestedAt") ?? "");
    if (!isDate(day)) throw new UserError("Isi tanggal pengajuan.");
    const { grandTotal, downPayment } = invoiceTotals(inv.items as unknown as InvoiceLine[], inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
    const mode = form.get("mode") === "nominal" ? "nominal" : "persen";
    const percent = mode === "persen" ? Number(String(form.get("percent") ?? "").replace(",", ".")) : null;
    if (percent !== null && (!Number.isFinite(percent) || percent <= 0 || percent > 100)) throw new UserError("Isi persen pembayaran 0–100.");
    const amount = percent !== null ? Math.round((grandTotal * percent) / 100) : Math.round(parseRupiah(form.get("amount")));
    if (!amount || amount <= 0) throw new UserError("Isi nominal pembayaran.");
    const stored = (inv.termins ?? []) as InvoiceTermin[];
    if (stored.some((t) => t.no === no && t.no !== original)) throw new UserError(`Termin ke-${no} sudah ada — ubah yang lama.`);
    const row: InvoiceTermin = { no, percent, amount, requestedAt: day, label: String(form.get("label") ?? "").trim().slice(0, 200) || null, note: String(form.get("note") ?? "").trim().slice(0, 300) || null, byName: me.name };
    const termins = [...stored.filter((t) => t.no !== original && t.no !== no), row].sort((a, b) => a.no - b.no);
    const all = terminRows({ ...inv, termins }, { downPayment });
    const sum = all.reduce((s, t) => s + t.amount, 0);
    if (sum > grandTotal + all.length) throw new UserError(`Jumlah semua termin (Rp ${sum.toLocaleString("id-ID")}) melebihi grand total invoice (Rp ${grandTotal.toLocaleString("id-ID")}).`);
    await db.update(schema.salesInvoices).set({ termins, updatedAt: new Date() }).where(eq(schema.salesInvoices.id, id));
    await logActivity(me, { action: "keuangan.invoice.termin", label: "Pengajuan pembayaran termin", summary: `${inv.number} · termin ke-${no} · Rp ${amount.toLocaleString("id-ID")}` });
    return { ok: true };
  });
  if ("error" in res) return res;
  revalidatePath(`${invoiceBase(issuer)}/${id}`);
  redirect(`${invoiceBase(issuer)}/${id}?ok=termin&t=${no}`);
}

export async function deleteInvoiceTermin(id: string, no: number): Promise<{ ok?: string; error?: string }> {
  const issuer = await issuerOfInvoice(id);
  const res = await guard(async () => {
    const me = await invoiceEditor(issuer);
    const db = await getDb();
    const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
    if (!inv) throw new UserError("Invoice tidak ditemukan.");
    const termins = ((inv.termins ?? []) as InvoiceTermin[]).filter((t) => t.no !== no);
    await db.update(schema.salesInvoices).set({ termins, updatedAt: new Date() }).where(eq(schema.salesInvoices.id, id));
    await logActivity(me, { action: "keuangan.invoice.termin", label: "Menghapus pengajuan termin", summary: `${inv.number} · termin ke-${no}` });
    return { ok: `Pengajuan termin ke-${no} dihapus.` };
  });
  revalidatePath(`${invoiceBase(issuer)}/${id}`);
  return res;
}

export async function deleteSalesInvoice(id: string): Promise<{ ok?: string; error?: string }> {
  const issuer = await issuerOfInvoice(id);
  const res = await guard(async () => {
    const me = await invoiceEditor(issuer);
    const db = await getDb();
    const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
    if (!inv) return { ok: "" };
    if (inv.status !== "draft") throw new UserError("Hanya invoice berstatus Draft yang bisa dihapus — ubah status ke Batal bila salah.");
    // Permintaan pemilik 09/12: invoice dihapus → surat jalan (tugas kirim) dari invoice ini ikut dihapus supaya hilang dari
    // tugas sopir dan stok tidak berkurang; PO-nya dibatalkan. Surat jalan yang sudah terkirim tidak disentuh.
    const shipments = (inv.shipments ?? []) as { deliveryId?: string }[];
    const deliveryIds = [...new Set(shipments.map((s) => s.deliveryId).filter((x): x is string => !!x))];
    for (const deliveryId of deliveryIds) {
      const d = await db.query.deliveries.findFirst({ where: eq(schema.deliveries.id, deliveryId) });
      if (!d || d.status === "terkirim") continue;
      const keys = await deliveryProofKeys(db, deliveryId, d.proofKey);
      if (d.driverId && d.status !== "batal") await notifyDriver(db, d.driverId, "dibatalkan", deliveryId, `Invoice ${inv.number} dihapus.`);
      await runBatch(db, [
        ...unpostDeliveryOps(db, deliveryId),
        db.delete(schema.deliveryLines).where(eq(schema.deliveryLines.deliveryId, deliveryId)),
        db.delete(schema.deliveryHistory).where(eq(schema.deliveryHistory.deliveryId, deliveryId)),
        db.delete(schema.deliveryProofs).where(eq(schema.deliveryProofs.deliveryId, deliveryId)),
        db.delete(schema.trackingLinks).where(eq(schema.trackingLinks.deliveryId, deliveryId)),
        db.delete(schema.deliveries).where(eq(schema.deliveries.id, deliveryId)),
      ]);
      for (const k of keys) await deleteImage(k);
      const left = await db.query.deliveries.findFirst({ where: eq(schema.deliveries.orderId, d.orderId) });
      if (!left) await db.update(schema.orders).set({ status: "batal", cancelReason: `Invoice ${inv.number} dihapus`, cancelledAt: new Date() }).where(eq(schema.orders.id, d.orderId));
      else await refreshOrderStatus(db, d.orderId);
    }
    await db.delete(schema.salesInvoices).where(eq(schema.salesInvoices.id, id));
    await syncBooks(db, id, issuer, me.id);
    await logActivity(me, { action: "keuangan.invoice.hapus", label: "Menghapus invoice", summary: inv.number });
    return { ok: "deleted" };
  });
  if ("error" in res) return res;
  redirect(invoiceBase(issuer));
}

/* ---------------- Surat jalan dari invoice (alur: invoice → surat jalan → penugasan sopir di Operasional) ---------------- */
/**
 * Keuangan membuat surat jalan dari invoice. Invoice pertama kali dikirim → dibuat satu PO pengiriman (ops_orders) berisi
 * seluruh barang invoice; tiap surat jalan = satu pengiriman (ops_deliveries) dari sisa PO itu. Sopir & armada boleh kosong:
 * Operasional menugaskan sopir. Stok keluar & jurnal HPP terposting per surat jalan saat truk berangkat (sama seperti alur lama).
 */
export async function createDeliveryFromInvoice(_prev: FormState, form: FormData): Promise<FormState> {
  const invoiceId = String(form.get("invoiceId") ?? "");
  // Invoice IB oleh Keuangan; Invoice U-Ditch juga oleh PIC U-Ditch (surat jalan SJ-UD/…, terpisah dari IB).
  const issuer = await issuerOfInvoice(invoiceId);
  const res = await guard(async () => {
    const me = await invoiceEditor(issuer);
    const db = await getDb();
    const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, invoiceId) });
    if (!inv) throw new UserError("Invoice tidak ditemukan.");
    if (inv.status === "batal") throw new UserError("Invoice sudah dibatalkan.");
    // Anak perusahaan terpisah dari IB: surat jalan dari invoice memotong stok & menjurnal HPP IB, jadi tidak untuk invoice U-Ditch / angkutan.
    // Invoice angkutan / CV. IBN tidak membuat surat jalan barang. U-Ditch: SJ-UD/… (stok keluar, tanpa jurnal HPP IB).
    if (inv.issuer === "eib" || inv.issuer === "ibn") throw new UserError("Invoice angkutan tidak membuat surat jalan barang.");
    const ud = inv.issuer === "ud";
    const items = inv.items as unknown as InvoiceLine[];
    const date = requireDate(form.get("date"), "Tanggal surat jalan");
    // "Buat PO & sopir" (sama dengan app kirim, 19/12/2026) — PO + surat jalan + tugas sopir sekaligus:
    // - kirim: dikirim sopir kita; sopir & kendaraan boleh langsung dipilih (atau ditugaskan nanti);
    // - ambil: diambil tamu di pabrik; sewa: kita sewa mobil — keduanya tanpa tugas sopir, surat jalan langsung selesai.
    const mode = parseDeliveryMode(form.get("mode"));
    const pickup = mode === "ambil", rental = mode === "sewa", noDriver = pickup || rental;
    const address = pickup ? (String(form.get("address") ?? "").trim() || "Diambil tamu di pabrik").slice(0, 500) : String(form.get("address") ?? "").trim().slice(0, 500);
    if (!pickup && address.length < 5) throw new UserError(rental ? "Isi alamat kirim (minimal 5 huruf)." : "Isi alamat kirim (minimal 5 huruf) untuk sopir.");
    const mapsUrl = String(form.get("mapsUrl") ?? "").trim().slice(0, 500);
    if (mapsUrl && !/^https?:\/\//i.test(mapsUrl)) throw new UserError("Tautan peta harus diawali https://");
    const siteContact = String(form.get("siteContact") ?? "").trim().slice(0, 120);
    const note = (hidePrices(String(form.get("note") ?? "").trim().slice(0, 1000)) ?? "");
    // Sopir & kendaraan kita (hanya "kirim"): harus ada dan aktif.
    const driverId = noDriver ? null : String(form.get("driverId") ?? "") || null;
    const vehicleId = noDriver ? null : String(form.get("vehicleId") ?? "") || null;
    const driver = driverId ? await db.query.drivers.findFirst({ where: eq(schema.drivers.id, driverId) }) : undefined;
    if (driverId && !driver) throw new UserError("Sopir tidak ditemukan.");
    if (driver && !driver.active) throw new UserError(`Sopir ${driver.name} sedang tidak tersedia (nonaktif). Pilih sopir lain.`);
    const vehicle = vehicleId ? await db.query.vehicles.findFirst({ where: eq(schema.vehicles.id, vehicleId) }) : undefined;
    if (vehicleId && !vehicle) throw new UserError("Kendaraan tidak ditemukan.");
    if (vehicle && !vehicle.active) throw new UserError(`Kendaraan ${vehicle.plate} sedang tidak aktif.`);
    // Diambil tamu / sewa mobil: nama sopir & plat (boleh kosong) tertulis di surat jalan; asal sewa & biaya sewa hanya di riwayat (tidak tercetak).
    const extDriver = rental ? String(form.get("extDriver") ?? "").trim().slice(0, 80) : "";
    const extPlate = noDriver ? String(form.get("extPlate") ?? "").trim().toUpperCase().slice(0, 20) : "";
    const rentalVendor = rental ? String(form.get("rentalVendor") ?? "").trim().slice(0, 120) : "";
    const rentalCost = rental ? Math.max(0, parseRupiah(form.get("rentalCost"))) : 0;
    const deliveryNote = noDriver ? [pickup ? PICKUP_TAG : RENTAL_TAG, extDriver ? `sopir ${extDriver}` : null, extPlate ? `plat ${extPlate}` : null, note].filter(Boolean).join(" · ") : note;
    const paid = inv.paidAmount ?? 0;
    const { grandTotal, subtotal, total } = invoiceTotals(items, inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
    // Harga per satuan di PO/SJ = harga setelah diskon barang & bagian diskon keseluruhan.
    const netPrice = (it: InvoiceLine) => (Number(it.quantity) || 0) > 0 ? Math.round((lineAmount(it) * (subtotal > 0 ? total / subtotal : 1)) / Number(it.quantity)) : Math.round(Number(it.price) || 0);
    // Persetujuan kirim tanpa DP cukup sekali per invoice (sama dengan app kirim, 12/12/2026).
    const approvedBefore = await shippedBefore(db, inv.shipments);
    if (!paid && inv.status !== "dp" && inv.status !== "lunas" && !approvedBefore && form.get("paymentConfirmed") !== "on") throw new UserError("Belum ada DP / pembayaran tercatat — catat pembayaran dulu atau centang persetujuan kirim.");
    const rows = parseRows(form.get("lines"));
    // Muat lebih dari sisa invoice (barang tambahan) — sudah dikonfirmasi di form.
    const allowOver = form.get("allowOver") === "1";
    const want = new Map(rows.map((r) => [Number(r.index), { qty: parseQty(r.qty), itemId: String(r.itemId ?? "") }]));

    // PO pengiriman invoice ini (dibuat sekali; dipakai lagi untuk kirim bertahap).
    let order = inv.orderId ? await db.query.orders.findFirst({ where: eq(schema.orders.id, inv.orderId) }) : undefined;
    if (order && (order.status === "batal" || order.status === "selesai")) order = undefined;
    // Barang yang sudah dikirim lewat app kirim ikut dikurangkan, supaya stok tidak terpotong dua kali (28/12/2026).
    const ship = (await invoiceShipping(db, [inv])).get(inv.id)!;
    if (!ship.elsewhere) throw new UserError("Rincian kiriman invoice ini di app kirim tidak terbaca atau barangnya berbeda, jadi sisanya tidak pasti. Muat ulang halaman; bila tetap begini, kirim dari app kirim.");
    const elsewhere = ship.elsewhere;
    const ops: Parameters<typeof runBatch>[1] = [];
    let orderLines: { id: string; itemId: string; sort: number }[] = [];
    if (order) {
      orderLines = await db.select({ id: schema.orderLines.id, itemId: schema.orderLines.itemId, sort: schema.orderLines.sort }).from(schema.orderLines).where(eq(schema.orderLines.orderId, order.id));
    } else {
      const catalog = await db.select().from(schema.items).where(eq(schema.items.active, true));
      const byId = new Map(catalog.map((i) => [i.id, i]));
      const orderId = crypto.randomUUID();
      // Baris jasa / ongkos (mis. Jasa pemasangan kanstin, Ongkos bongkar) bukan barang kirim: tidak masuk PO / surat jalan,
      // walaupun ada barang stok yang terpilih untuknya (19/12/2026, sama dengan app kirim).
      const lines = items.flatMap((it, idx) => {
        const open = Math.max(0, (Number(it.quantity) || 0) - elsewhere[idx]);
        if (isServiceName(it.name) || (elsewhere[idx] > 0 && open <= 1e-9 && !(want.get(idx)?.qty))) return [];
        const item = byId.get(want.get(idx)?.itemId ?? "");
        if (!item) throw new UserError(`Pilih barang stok untuk "${it.name}".`);
        return [{ id: crypto.randomUUID(), orderId, itemId: item.id, description: [it.name, it.keterangan].filter(Boolean).join(" — ").slice(0, 300), qty: open, unit: it.unit || item.unit, price: netPrice(it), sort: idx }];
      });
      if (!lines.length) throw new UserError("Tidak ada barang yang dikirim (hanya jasa).");
      // Pelanggan: lewat nomor HP, atau nama persis; bila belum ada dibuat baru.
      const phone = normPhone(inv.customerPhone ?? "");
      let contactId = phone ? (await findCustomerByPhone(db, phone))?.id ?? null : null;
      if (!contactId) contactId = (await db.get<{ id: string }>(sql`select id from fin_contacts where active = 1 and kind <> 'pemasok' and lower(name) = ${inv.customerName.toLowerCase()} limit 1`))?.id ?? null;
      const newContactId = contactId ? null : crypto.randomUUID();
      const number = await nextNumber(db, ud ? "PO-UD" : "PO", date);
      const paymentStatus = paid >= grandTotal ? "lunas" as const : "belum_lunas" as const;
      ops.push(
        newContactId ? db.insert(schema.contacts).values({ id: newContactId, kind: "pelanggan", name: inv.customerName, phone, address: inv.customerAddress ?? address }) : null,
        db.insert(schema.orders).values({
          id: orderId, number, date, contactId: contactId ?? newContactId!, customerRef: inv.poNumber ?? "", project: "", address, mapsUrl, siteContact, requestedDate: date,
          status: "dikonfirmasi", note: `Invoice ${inv.number}`, externalRef: inv.number, paymentStatus,
          paymentConfirmedBy: paymentStatus === "belum_lunas" ? me.id : null, paymentConfirmedAt: paymentStatus === "belum_lunas" ? new Date() : null, createdBy: me.id,
        }),
        ...insertMany(db, schema.orderLines, lines),
      );
      order = { id: orderId, number } as unknown as NonNullable<typeof order>;
      orderLines = lines.map((l) => ({ id: l.id, itemId: l.itemId, sort: l.sort }));
    }
    // Jumlah dikirim per barang tidak boleh melebihi sisa (surat jalan batal tidak dihitung).
    const prog = inv.orderId && order!.id === inv.orderId ? await orderProgress(db, order!.id) : [];
    const deliveryId = crypto.randomUUID();
    const dl: { deliveryId: string; orderLineId: string; itemId: string; qty: number }[] = [];
    const shipped: { index: number; quantity: number }[] = [];
    for (const ol of orderLines) {
      const qty = want.get(ol.sort)?.qty ?? 0;
      if (qty <= 1e-9) continue;
      const it = items[ol.sort];
      if (it && isServiceName(it.name)) continue;
      const p = prog.find((x) => x.id === ol.id);
      const unsent = Math.max(0, Number(it?.quantity ?? 0) - (elsewhere[ol.sort] ?? 0));
      const left = p ? Math.max(0, Math.min(p.qty - p.scheduled, ship.rest.find((r) => r.index === ol.sort)?.left ?? 0)) : unsent;
      if (!allowOver && qty > left + 1e-9) throw new UserError(`${it?.name ?? "Barang"}: sisa hanya ${left.toLocaleString("id-ID")} ${it?.unit ?? ""}.`);
      dl.push({ deliveryId, orderLineId: ol.id, itemId: ol.itemId, qty });
      shipped.push({ index: ol.sort, quantity: qty });
    }
    if (!dl.length) throw new UserError("Isi jumlah barang yang dikirim di surat jalan ini.");
    const sjNumber = await nextNumber(db, ud ? "SJ-UD" : "SJ", date);
    const shipments = [...((inv.shipments ?? []) as unknown[]), { deliveryId, deliveryNumber: sjNumber, orderId: order!.id, poNumber: order!.number, date, createdAt: new Date().toISOString(), createdByName: me.name, items: shipped }];
    await runBatch(db, [
      ...ops,
      noDriver
        ? db.insert(schema.deliveries).values({ id: deliveryId, number: sjNumber, orderId: order!.id, date, status: "terkirim", note: deliveryNote, loadedAt: new Date(), departedAt: new Date(), arrivedAt: new Date(), deliveredAt: new Date(), receivedBy: pickup ? String(form.get("receivedBy") ?? "").trim().slice(0, 120) || inv.customerName : "", createdBy: me.id })
        : db.insert(schema.deliveries).values({ id: deliveryId, number: sjNumber, orderId: order!.id, date, status: "dijadwalkan", driverId, vehicleId, note: deliveryNote, createdBy: me.id }),
      ...insertMany(db, schema.deliveryLines, dl),
      db.insert(schema.deliveryHistory).values({
        deliveryId, fromStatus: null, toStatus: noDriver ? "terkirim" : "dijadwalkan", changedBy: me.id,
        note: pickup ? `Diambil tamu · surat jalan ${ud ? "U-Ditch" : "Keuangan"} dari invoice ${inv.number}`
          : rental ? [`Sewa mobil`, rentalVendor ? `sewa dari ${rentalVendor}` : null, rentalCost ? `biaya sewa Rp ${rentalCost.toLocaleString("id-ID")}` : null, `surat jalan ${ud ? "U-Ditch" : "Keuangan"} dari invoice ${inv.number}`].filter(Boolean).join(" · ")
          : `PO & surat jalan dibuat ${ud ? "U-Ditch" : "Keuangan"} dari invoice ${inv.number}${driver ? ` · sopir ${driver.name}${vehicle ? ` / ${vehicle.plate}` : ""} ditugaskan` : vehicle ? ` · armada ${vehicle.plate}` : ""}`,
      }),
      db.update(schema.salesInvoices).set({ orderId: order!.id, orderPoNumber: order!.number, shipments, updatedAt: new Date() }).where(eq(schema.salesInvoices.id, inv.id)),
      noDriver || driverId ? null : notificationOp(db, "umum", deliveryId, ud ? "Surat jalan U-Ditch baru perlu ditugaskan sopir" : "Surat jalan baru perlu ditugaskan sopir", `${sjNumber} · ${inv.customerName} · invoice ${inv.number}`),
    ]);
    // Stok berkurang saat surat jalan dibuat (dikirim, diambil tamu, maupun sewa mobil).
    await repostDelivery(db, deliveryId, me.id);
    if (noDriver) await refreshOrderStatus(db, order!.id);
    // Barang dikirim → invoice menjadi "jadi" walau belum dibayar: dibukukan sebagai piutang.
    await syncLedgerForShipping(db, { orderIds: [order!.id] }, me);
    // Sopir yang langsung dipilih menerima push "tugas baru" (seperti penugasan dari Operasional).
    if (driverId) await notifyDriver(db, driverId, "baru", deliveryId);
    await logActivity(me, { action: "keuangan.surat_jalan_dari_invoice", label: "Membuat PO & surat jalan dari invoice", summary: `${sjNumber} dari ${inv.number}${pickup ? " · diambil tamu" : rental ? " · sewa mobil" : driver ? ` · sopir ${driver.name}` : ""}` });
    return { id: deliveryId, number: sjNumber };
  });
  if ("error" in res) return res;
  if (issuer === "ud") {
    revalidatePath(`/anak-usaha/invoice-uditch/${invoiceId}`);
    redirect(`/anak-usaha/surat-jalan-uditch?ok=${encodeURIComponent(res.number)}`);
  }
  revalidatePath(`/akuntansi/dokumen/invoice/${invoiceId}`);
  redirect(`/akuntansi/dokumen/surat-jalan/${res.id}?ok=baru`);
}

/** Bukukan ulang semua invoice IN-IB mulai 1/12/2026 ke buku besar (setelah salin dari app kirim / bila perlu disamakan). */
export async function resyncInvoiceLedger(): Promise<{ ok?: string; error?: string }> {
  const me = await requireModuleWrite("keuangan");
  const res = await guard(async () => {
    const db = await getDb();
    const n = await syncAllInvoiceLedger(db, me.id);
    const c = await db.get<{ n: number; t: number }>(sql`select count(*) n, coalesce(sum(total), 0) t from fin_invoices where id like ${"opsinv_%"}`);
    await logActivity(me, { action: "keuangan.invoice.bukukan", label: "Membukukan ulang invoice", summary: `${n} invoice diperiksa, ${c?.n ?? 0} dibukukan` });
    return { ok: `${n} invoice IN-IB diperiksa · ${c?.n ?? 0} invoice sejak ${LEDGER_START.split("-").reverse().join("/")} dibukukan (total Rp${Number(c?.t ?? 0).toLocaleString("id-ID")}).` };
  });
  revalidatePath("/akuntansi/dokumen/invoice");
  return res;
}
