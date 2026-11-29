// Bahan baku IBN (dibeli Lina / CV. Istana Bangun Nusantara). Keputusan pemilik 29/11/2026:
// - Masuk stok IB: bahan diantar ke pabrik IB → ikut tercatat di Barang masuk IB (bahan baku), stok IBN di IB bertambah.
// - Langsung ke tamu: IBN sebagai pihak ekspedisi (belanja di pemasok, diantar ke tamu) → tidak mengubah stok.
// - Keluar dari IB: lewat surat jalan (No. SJ wajib) atau dipakai produksi IB (paving, genteng, dll.) → stok berkurang.
// Dibayar TF / Cash Lina → uang keluar di Operational U-Ditch; tempo → hutang di Hutang Piutang U-Ditch.
export const IBN_PRODUCTS = ["Paving", "Genteng", "U-Ditch", "Buis Beton", "Kanstin", "Batako", "Grass Block", "Lainnya"] as const;
export const IBN_MATERIALS = ["Pasir", "Semen", "Split", "Abu Batu", "Batu", "Besi Beton", "Wiremesh", "Aditive", "Pewarna", "Cat Genteng"] as const;
export const IBN_UNITS = ["m³", "rit", "sak", "kg", "ton", "batang", "lembar", "liter", "pcs"] as const;

export type IbnKind = "stok" | "langsung" | "sj" | "pakai";
export const IBN_KIND_LABEL: Record<IbnKind, string> = {
  stok: "Beli · masuk stok IB",
  langsung: "Beli · langsung ke tamu (tidak mengurangi stok)",
  sj: "Keluar · surat jalan",
  pakai: "Keluar · dipakai produksi IB",
};

/** Kategori biaya Operational U-Ditch menurut nama bahan. */
export function materialCategory(name: string) {
  const n = name.toLowerCase();
  if (n.includes("semen")) return "A01";
  if (n.includes("pasir")) return "A02";
  if (/split|batu|abu/.test(n)) return "A03";
  if (/besi|wiremesh|wire mesh/.test(n)) return "A04";
  if (/aditiv|additiv/.test(n)) return "A05";
  return "A07";
}

export const materialKey = (name: string, unit: string) => `${name.trim().toLowerCase()}|${unit}`;
