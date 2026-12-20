// Pengajuan pembayaran termin (pemilik 20/12/2026, sama dengan app kirim): "untuk invoice bisa buatkan lagi pengajuan pembayaran
// termin ke 2", "untuk termin diatas 1 bisa set untuk pembayaran brp persen". Termin 1 = uang muka invoice; termin ke-2 dst.
// diajukan dengan persen dari nilai kontrak (nominal = persen × grand total) atau nominal langsung. Status invoice tidak berubah.
import { wibDay } from "@/lib/erp/salesInvoice";

export type InvoiceTermin = { no: number; percent: number | null; amount: number; requestedAt: string; label?: string | null; note?: string | null; byName?: string | null };
export type TerminRow = InvoiceTermin & { fromDownPayment: boolean };

/** Jadwal termin: termin 1 dari uang muka invoice (bila ada & tidak diganti pengajuan termin 1), lalu pengajuan tersimpan, urut nomor. */
export function terminRows(inv: { termins?: InvoiceTermin[] | null; downPaymentPercent: number | null; downPaymentAmount: number | null; invoiceDate: Date }, totals: { downPayment: number | null }): TerminRow[] {
  const stored = [...(inv.termins ?? [])].sort((a, b) => a.no - b.no).map((row) => ({ ...row, fromDownPayment: false }));
  if (totals.downPayment === null || stored.some((row) => row.no === 1)) return stored;
  return [{ no: 1, percent: inv.downPaymentAmount ? null : inv.downPaymentPercent, amount: totals.downPayment, requestedAt: wibDay(inv.invoiceDate), label: "Uang muka (Down Payment)", note: null, byName: null, fromDownPayment: true }, ...stored];
}

/** Persen termin: yang diisi, atau dihitung dari nominal ÷ grand total (2 desimal). */
export const terminPercent = (row: Pick<InvoiceTermin, "percent" | "amount">, grandTotal: number) => row.percent ?? (grandTotal ? Math.round((row.amount / grandTotal) * 10000) / 100 : 0);

/** Nomor pengajuan: nomor faktur + /T{n}, mis. IN-IB-0001321/T2. */
export const terminNumber = (invoiceNumber: string, no: number) => `${invoiceNumber}/T${no}`;

/**
 * Rencana termin dari syarat pembayaran surat penawaran ("1. Down Payment 30%", "2. Pembayaran Tahap Ke-2 40%", "3. Pelunasan ...").
 * Di web baris syarat tersimpan sebagai satu teks (dipisah baris baru). Urutan baris bernomor = nomor termin; persen = angka % terakhir.
 */
export function quotationTerminPlan(terms: { label: string; lines: string | string[] }[] | null | undefined) {
  const linesOf = (t: { lines: string | string[] }) => (Array.isArray(t.lines) ? t.lines : String(t.lines ?? "").split(/\r?\n/));
  const term = terms?.find((t) => /pembayaran|termin/i.test(t.label)) ?? terms?.find((t) => linesOf(t).some((line) => /termin/i.test(line)));
  return (term ? linesOf(term) : []).filter((line) => /^\s*\d+\s*[.)]/.test(line)).map((line, index) => {
    const text = line.replace(/^\s*\d+\s*[.)]\s*/, "").trim();
    const found = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].at(-1);
    return { no: index + 1, label: text.replace(/\s*(?:sebesar|sebanyak)?\s*\d+(?:[.,]\d+)?\s*%\s*$/i, "").trim() || text, percent: found ? Number(found[1].replace(",", ".")) : null };
  });
}

/** Uraian termin: yang diisi kantor, rencana di surat penawaran, atau bawaan. */
export function terminLabel(row: Pick<InvoiceTermin, "no" | "label">, plan: ReturnType<typeof quotationTerminPlan>) {
  if (row.label?.trim()) return row.label.trim();
  return plan.find((p) => p.no === row.no)?.label || (row.no === 1 ? "Uang muka (Down Payment)" : `Pembayaran tahap ke-${row.no}`);
}
