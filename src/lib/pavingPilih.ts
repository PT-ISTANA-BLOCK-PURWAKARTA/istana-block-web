// Pilihan jenis paving di halaman produk & landing: harga hanya dari tabel harga produk (panel), tidak ada harga di kode.
// Harga per jenis = gratis ongkir (keputusan pemilik 31/12/2026).
import type { PriceRow } from "@/db/schema";
import { rupiah } from "./format";
import { PAVING_CATALOG, type ProductId } from "./paving/catalog";

export type PavingColor = { key: "N" | "M" | "H"; label: string; extra: number | null };
export type PavingThick = { cm: number; price: number | null };
export type PavingType = { key: ProductId; label: string; size: string; pcsPerM2: number; thick: PavingThick[]; colors: PavingColor[] };

const LABEL: [ProductId, string, RegExp][] = [
  ["truepave", "Bata", /bata|truepave/i],
  ["hexagon", "Hexagon", /hexagon|segi enam/i],
  ["fp21", "Ubin 21", /21 × 21/],
  ["fp30", "Ubin 30", /30 × 30/],
  ["grass", "Grass block", /grass/i],
];

/** Baris "Tambahan warna" (Rp per m² untuk merah / hitam). */
const isColorRow = (r: PriceRow) => /tambahan warna/i.test(`${r.group} ${r.variant}`);

export function pavingTypes(rows: PriceRow[]): PavingType[] {
  const extra = rows.find(isColorRow)?.price ?? null;
  return LABEL.flatMap(([id, label, re]) => {
    const mine = rows.filter((r) => r.unit === "m²" && !isColorRow(r) && re.test(r.variant));
    if (!mine.length) return [];
    const c = PAVING_CATALOG[id];
    const thick = c.tebalCm.map((cm) => {
      // "tebal 6 cm" / "tebal 6 & 8 cm"; baris tanpa tebal berlaku untuk semua tebal jenis itu.
      const row = mine.find((r) => (r.detail.match(/tebal ([\d &,]+)cm/i)?.[1].match(/\d+/g) ?? [String(cm)]).includes(String(cm)));
      return { cm, price: row?.price ?? null };
    });
    const colors = ([["N", "Abu", 0], ["M", "Merah", extra], ["H", "Hitam", extra]] as const)
      .filter(([k]) => (c.colors as readonly string[]).includes(k)).map(([key, l, e]) => ({ key, label: l, extra: e }));
    return [{ key: id, label, size: c.sizeLabel, pcsPerM2: c.labelPcsPerM2, thick, colors }];
  });
}

export function pavingEstimate(t: PavingType, thick: PavingThick, color: PavingColor, m2: number | null) {
  const perM2 = thick.price != null && color.extra != null ? thick.price + color.extra : null;
  return {
    perM2,
    pcs: m2 == null ? null : Math.ceil(m2 * t.pcsPerM2 - 1e-9),
    total: perM2 != null && m2 != null ? Math.round(perM2 * m2) : null,
  };
}

const num = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });

export function pavingWaText(t: PavingType, thick: PavingThick, color: PavingColor, m2: number | null, fromAds = false) {
  const e = pavingEstimate(t, thick, color, m2);
  return [
    `Halo Istana Block, saya ${fromAds ? "dari iklan Google, " : ""}mau minta penawaran paving block.`,
    `Jenis: ${t.label} ${t.size}, tebal ${thick.cm} cm, ${color.label.toLowerCase()}${e.perM2 != null ? ` (${rupiah(e.perM2)}/m²)` : ""}`,
    `Luas: ${m2 != null ? `${num(m2)} m² = sekitar ${num(e.pcs!)} pcs` : "..."}`,
    ...(e.total != null ? [`Perkiraan barang: ${rupiah(e.total)} (gratis ongkir)`] : []),
    "Lokasi kirim: ...",
    "Mohon harga terbaiknya.",
  ].join("\n");
}
