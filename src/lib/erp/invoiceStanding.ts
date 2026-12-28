import { isServiceName } from "@/lib/erp/services";
// Invoice "jadi" (keputusan pemilik 26/12/2026, sama dengan app kirim — shared/invoice.ts):
//  - jadi  = sudah ada DP / pembayaran, ATAU barangnya sudah dikirim / diambil (walau belum dibayar);
//  - calon = belum dibayar dan belum dikirim: belum dihitung sebagai penjualan;
//  - piutang = barang sudah dikirim tetapi belum lunas: sisa tagihannya.
export type InvoiceStanding = { state: "batal" | "calon" | "jadi"; receivable: number };

export function invoiceStanding(inv: { status: string; paidAmount?: number | null }, grandTotal: number, shipped: boolean): InvoiceStanding {
  if (inv.status === "batal") return { state: "batal", receivable: 0 };
  const paid = inv.paidAmount ?? 0;
  const settled = inv.status === "dp" || inv.status === "lunas" || paid > 0;
  if (!settled && !shipped) return { state: "calon", receivable: 0 };
  return { state: "jadi", receivable: shipped && inv.status !== "lunas" ? Math.max(0, Math.round(grandTotal - paid)) : 0 };
}

/** Nomor invoice yang tertulis di catatan surat jalan manual ("Faktur IN-IB-0001329"). */
export const invoiceRefs = (note: string | null | undefined) => note?.match(/\bIN-[A-Z]+-\d+/g) ?? [];

export type RemainingLine = { index: number; name: string; unit: string; quantity: number; left: number };

/** Sisa kirim per baris invoice = jumlah − surat jalan web − kiriman app kirim. Baris jasa / ongkos bukan barang. */
export function remainingLines(items: { name: string; unit?: string; quantity: number }[], sent: number[], elsewhere: number[]): RemainingLine[] {
  return items.flatMap((it, index) => {
    const quantity = Number(it.quantity) || 0;
    if (isServiceName(it.name) || quantity <= 0) return [];
    return [{ index, name: it.name, unit: it.unit ?? "", quantity, left: Math.max(0, Math.round((quantity - (sent[index] ?? 0) - (elsewhere[index] ?? 0)) * 1e6) / 1e6) }];
  });
}
