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

export type OrderLeft = { id: string; status: string; name: string; rest: number | null; blind: number };

/**
 * Baris PO yang masih boleh dibuatkan surat jalan. PO yang sudah terkirim / selesai tidak; begitu juga PO impor app lama yang surat jalannya
 * tanpa rincian barang (blind) — sisanya tidak bisa dihitung, dan mengirim ulang akan memotong stok dua kali. Baris jasa / ongkos tidak dihitung.
 */
export function stillOpen(r: Omit<OrderLeft, "id">) {
  if (r.status === "batal") return true;
  if (r.status === "terkirim" || r.status === "selesai" || r.blind) return false;
  return (r.rest ?? 0) > 1e-9 && !isServiceName(r.name);
}
