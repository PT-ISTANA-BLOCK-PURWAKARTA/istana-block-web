/** Penyesuaian stok dibuka dari dua aplikasi, tetapi datanya satu (inv_adjustments): yang beda hanya alamat & tombol kembalinya. */
export type AdjustArea = "operasional" | "keuangan";
export const ADJUST_BASE: Record<AdjustArea, string> = {
  operasional: "/operasional/stok/penyesuaian",
  keuangan: "/akuntansi/penyesuaian-stok",
};
export const adjustArea = (v: unknown): AdjustArea => (v === "keuangan" ? "keuangan" : "operasional");
