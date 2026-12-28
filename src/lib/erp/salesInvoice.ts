// Invoice penjualan (padanan invoice app lama, tabel ops_sales_invoices): penerbit, nomor, status, hitungan total.

export const INVOICE_ISSUERS = [
  { key: "ib", label: "PT. Istana Block Purwakarta", prefix: "IN-IB-" },
  { key: "ibn", label: "CV. Istana Bangun Nusantara", prefix: "IN-IBN-" },
  { key: "polos", label: "Tanpa kop (kosongan)", prefix: "IN-K-" },
  { key: "eib", label: "Ekspedisi Istana Block", prefix: "IN-EIB-" },
  // Invoice U-Ditch: tetap PT. Istana Block (kop sama), dibedakan judul INVOICE U-DITCH & nomor sendiri; pembukuan terpisah dari IB.
  { key: "ud", label: "PT. Istana Block · U-Ditch", prefix: "IN-UD-" },
] as const;
export const issuerOf = (key: string | null | undefined) => INVOICE_ISSUERS.find((i) => i.key === key) ?? INVOICE_ISSUERS[0];
/** Nomor invoice manual terakhir sebelum memakai aplikasi: IN-IB-0001256 (22 Sep 2026). */
export const LAST_MANUAL_INVOICE_SEQ = 1256;
export const invoiceNumber = (seq: number, issuer = "ib") => `${issuerOf(issuer).prefix}${String(seq).padStart(7, "0")}`;

/** Nomor berikutnya = setelah urutan tertinggi, dan bukan nomor yang sudah terpakai (juga yang diketik manual, seq 0). */
export function firstFreeNumber(rows: { seq: number; number: string }[], last: number, make: (seq: number) => string) {
  const used = new Set(rows.map((r) => r.number.toUpperCase()));
  let seq = rows.reduce((m, r) => Math.max(m, Number(r.seq) || 0), last) + 1;
  while (used.has(make(seq))) seq++;
  return { seq, number: make(seq) };
}

export const INVOICE_STATUS_LABEL: Record<string, string> = { draft: "Draft", terkirim: "Terkirim", dp: "DP", lunas: "Lunas", batal: "Batal" };
export const PAYMENT_METHODS = ["Transfer BCA Istana Block", "Transfer BCA Hamad Salim Hilabi", "Transfer BCA Muhamad Abdulah", "Transfer BCA Cepi", "Tunai", "Lainnya"];
export const INVOICE_NOTE = "Barang yang sudah dibeli tidak dapat dikembalikan atau ditukar";
export const EIB_BANK = { name: "BCA A/N CEPI SEPTIAN KUSUMAH", account: "2313318109" } as const;
/** Cara bayar Invoice U-Ditch: masuk saldo Lina di Operational U-Ditch (tunai → Cash Lina, selain itu → TF Lina). */
export const UDITCH_PAYMENT_METHODS = ["Transfer BCA Muhamad Abdulah (TF Lina)", "Tunai (Cash Lina)", "Lainnya"];
/** Rekening invoice U-Ditch (dipakai invoice U-Ditch IN-IB-0001273/1275/1283/1284 sebelumnya). */
export const UDITCH_BANK = { name: "BCA A/N MUHAMAD ABDULAH", account: "231 330 3900" } as const;

/** keterangan: isian bebas per baris (mis. ukuran/luas custom, + jasa bongkar) — pengganti barang CUSTOM-* app lama (keputusan pemilik 01/12/2026). */
export type InvoiceLine = { name: string; keterangan?: string; unit: string; quantity: number; price: number; plateNumber?: string; driverName?: string; cargo?: string;
  /** Diskon per barang (07/12/2026): persen, atau potongan Rp per satuan (130.000 diskon 10.000 → 120.000). */
  discount?: number; discountAmount?: number };

/** Jumlah satu baris setelah diskon barang. */
/** Harga satuan setelah diskon barang. */
export const netUnitPrice = (i: Pick<InvoiceLine, "price" | "discount" | "discountAmount">) => Math.max(0, (Number(i.price) || 0) * (1 - Math.min(100, Math.max(0, Number(i.discount) || 0)) / 100) - Math.max(0, Number(i.discountAmount) || 0));
export const lineAmount = (i: Pick<InvoiceLine, "quantity" | "price" | "discount" | "discountAmount">) => (Number(i.quantity) || 0) * netUnitPrice(i);
/** Diskon keseluruhan invoice: persen dari subtotal, atau nominal Rp (menggantikan persen). */
export type InvoiceDiscount = { discountPercent?: number | null; discountAmount?: number | null } | null | undefined;
export const discountOf = (r: { discount_percent?: number | null; discount_amount?: number | null }): InvoiceDiscount => ({ discountPercent: r.discount_percent ?? null, discountAmount: r.discount_amount ?? null });

/** Subtotal (setelah diskon barang) → diskon keseluruhan → Total → PPN → Grand total → uang muka (nominal, atau persen dari grand total) → sisa. Dibulatkan ke rupiah. */
export function invoiceTotals(items: InvoiceLine[], ppnPercent: number, downPaymentPercent: number | null, downPaymentAmount: number | null = null, invoiceDiscount: InvoiceDiscount = null) {
  const subtotal = Math.round(items.reduce((s, i) => s + lineAmount(i), 0));
  const discount = Math.min(subtotal, invoiceDiscount?.discountAmount ? Math.round(invoiceDiscount.discountAmount) : invoiceDiscount?.discountPercent ? Math.round((subtotal * Math.min(100, invoiceDiscount.discountPercent)) / 100) : 0);
  const total = subtotal - discount;
  const ppn = Math.round((total * (ppnPercent || 0)) / 100);
  const grandTotal = total + ppn;
  const downPayment = downPaymentAmount ? Math.min(grandTotal, Math.round(downPaymentAmount)) : downPaymentPercent ? Math.round((grandTotal * downPaymentPercent) / 100) : null;
  return { subtotal, discount, total, ppn, grandTotal, downPayment, remaining: downPayment === null ? null : grandTotal - downPayment };
}

/** Satu kali pembayaran invoice (DP bisa beberapa kali). paidAt = ISO. */
export type InvoicePayment = { amount: number; paidAt: string; method?: string | null; note?: string | null; byName?: string | null };
/** Daftar pembayaran; invoice lama (sebelum riwayat pembayaran) memakai satu baris dari paidAmount. */
export function paymentsOf(inv: { payments?: InvoicePayment[] | null; paidAmount?: number | null; paidAt?: Date | null; paymentMethod?: string | null; paymentNote?: string | null; paidByName?: string | null }): InvoicePayment[] {
  if (inv.payments?.length) return inv.payments;
  if (!inv.paidAmount) return [];
  return [{ amount: inv.paidAmount, paidAt: (inv.paidAt ?? new Date()).toISOString(), method: inv.paymentMethod ?? null, note: inv.paymentNote ?? null, byName: inv.paidByName ?? null }];
}
/**
 * Baris pembayaran di faktur (permintaan pemilik 12/12/2026): bila sudah ada pembayaran tercatat, tampil tiap pembayaran
 * (Uang Muka 1, 2, ... / Pelunasan, dengan tanggal) dan Sisa = grand total − semua pembayaran. Belum ada pembayaran → uang muka yang direncanakan.
 */
export function paidRows(inv: Parameters<typeof paymentsOf>[0] & { status: string; downPaymentPercent: number | null; downPaymentAmount: number | null }, t: ReturnType<typeof invoiceTotals>): [string, number][] {
  const payments = inv.status === "batal" ? [] : paymentsOf(inv);
  const pctText = (v: number) => `${v.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
  if (!payments.length) return t.downPayment !== null ? [[inv.downPaymentAmount || !inv.downPaymentPercent ? "Uang Muka" : `Uang Muka ${pctText(inv.downPaymentPercent)}`, t.downPayment], ["Sisa", t.remaining ?? 0]] : [];
  const day = (iso: string) => new Date(iso).toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Jakarta" });
  let running = 0;
  const rows = payments.map((row, index): [string, number] => {
    running += row.amount;
    const label = index === payments.length - 1 && running >= t.grandTotal && index > 0 ? "Pelunasan" : running >= t.grandTotal && payments.length === 1 ? "Dibayar" : payments.length > 1 ? `Uang Muka ${index + 1}` : "Uang Muka";
    return [`${label} (${day(row.paidAt)})`, row.amount];
  });
  return [...rows, ["Sisa", Math.max(0, t.grandTotal - running)]];
}

export type InvoiceFormValue = {
  id?: string; number: string; issuer: string; invoiceDate: string; quotationId: string; customerName: string; customerAddress: string; customerPhone: string; poNumber: string;
  items: { name: string; keterangan?: string; unit: string; quantity: string; price: string; discount?: string; discountMode?: "persen" | "nominal"; plateNumber?: string; driverName?: string; cargo?: string }[]; route?: string; shipDate?: string; ppnPercent: string; discountMode?: "persen" | "nominal"; discountValue?: string; dpMode: "none" | "persen" | "nominal"; downPaymentPercent: string; downPaymentAmount: string;
  note: string; bankName: string; bankAccount: string; signerId: string; signerName: string;
};

export const wibDay = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
