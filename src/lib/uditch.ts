// Pilihan ukuran U-Ditch di halaman produk & landing: semua angka dari tabel harga produk (panel), tidak ada harga di kode.
import type { PriceRow } from "@/db/schema";
import { rupiah } from "./format";

export type UditchCover = { kind: "hd" | "ld"; label: string; price: number | null; load: string };
export type UditchSize = { key: string; label: string; weight: string; price: number | null; covers: UditchCover[] };

/** 1 unit U-Ditch 1,2 m ditutup 2 cover 60 cm. */
export const UNIT_METERS = 1.2;
export const COVERS_PER_UNIT = 2;

const mm = (v: string) => (v.match(/\d+/g) ?? []).map(Number);

export function uditchSizes(rows: PriceRow[]): UditchSize[] {
  const cover = (kind: "hd" | "ld", word: string, width: number): UditchCover[] =>
    rows.filter((r) => r.group.toLowerCase().includes(`cover ${word}`) && mm(r.variant)[0] === width && mm(r.variant)[1] === 600).slice(0, 1)
      .map((r) => ({ kind, label: `Cover ${word}`, price: r.price, load: r.detail }));
  return rows.flatMap((r) => {
    const [w, h, l] = mm(r.variant);
    if (!/u-?ditch/i.test(r.group) || l !== UNIT_METERS * 1000) return [];
    return [{ key: `${w / 10}x${h / 10}`, label: `${w / 10}×${h / 10}`, weight: r.detail, price: r.price, covers: [...cover("hd", "heavy duty", w), ...cover("ld", "light duty", w)] }];
  });
}

/** Isian meter: "25", "25,5" atau "1.200" (ribuan). Kosong / tidak masuk akal = null. */
export function parseMeters(v: string): number | null {
  const n = Number(v.trim().replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 && n <= 100_000 ? n : null;
}

export function uditchEstimate(size: UditchSize, cover: UditchCover | undefined, meters: number | null) {
  // Pembulatan ke atas dengan toleransi pecahan biner (12 m / 1,2 = tepat 10 unit).
  const units = meters == null ? 1 : Math.max(1, Math.ceil(meters / UNIT_METERS - 1e-9));
  const covers = cover ? units * COVERS_PER_UNIT : 0;
  const known = size.price != null && (!cover || cover.price != null);
  return { units, covers, total: known ? units * size.price! + covers * (cover?.price ?? 0) : null };
}

const num = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });

export function uditchWaText(size: UditchSize, cover: UditchCover | undefined, meters: number | null, fromAds = false) {
  const e = uditchEstimate(size, cover, meters);
  return [
    `Halo Istana Block, saya ${fromAds ? "dari iklan Google, " : ""}mau minta penawaran U-Ditch.`,
    `Ukuran: ${size.label} cm, panjang 1,2 m${size.price != null ? ` (${rupiah(size.price)}/unit)` : ""}`,
    `Jumlah: ${meters != null ? `${num(meters)} m saluran = ${num(e.units)} unit` : "..."}`,
    `Cover: ${cover ? `${cover.label}${meters != null ? `, ${num(e.covers)} pcs` : ""}` : "tanpa cover"}`,
    ...(meters != null && e.total != null ? [`Perkiraan barang: ${rupiah(e.total)} (belum ongkir)`] : []),
    "Lokasi kirim: ...",
    "Mohon harga terbaiknya.",
  ].join("\n");
}
