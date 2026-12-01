// Bahan Baku & Stok U-Ditch (permintaan pemilik 01/12/2026, "catat masuk & pakai"):
// - beli    : bahan masuk gudang U-Ditch. Dibayar TF/Cash Lina → uang keluar di Operational U-Ditch (source_key bahanud:<id>),
//             tempo → hutang di Hutang Piutang U-Ditch.
// - pakai   : dipakai produksi U-Ditch / tutup → stok berkurang.
// - koreksi : hasil hitung fisik (jumlah boleh minus / plus) → stok disesuaikan.
// Stok = beli + koreksi − pakai, per bahan + satuan.
export const UD_MATERIALS = ["Semen", "Pasir", "Split", "Abu Batu", "Basecourse", "Wiremesh", "Besi Beton", "Aditive", "Solar Molen", "Lainnya"] as const;
export const UD_UNITS = ["sak", "kg", "ton", "m³", "rit", "lembar", "batang", "liter", "pcs"] as const;
export const UD_PRODUCTS = ["U-Ditch", "Tutup U-Ditch", "Buis Beton", "Lainnya"] as const;

export type UdKind = "beli" | "pakai" | "koreksi";
export const UD_KIND_LABEL: Record<UdKind, string> = {
  beli: "Beli · masuk stok",
  pakai: "Pakai · produksi",
  koreksi: "Koreksi · hitung fisik",
};

export const udMaterialKey = (name: string, unit: string) => `${name.trim().toLowerCase()}|${unit}`;
/** Pengaruh ke stok: beli +, pakai −, koreksi sesuai tanda jumlah. */
export const udStockDelta = (kind: string, qty: number) => (kind === "pakai" ? -qty : qty);
