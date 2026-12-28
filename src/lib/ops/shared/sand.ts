import type { SandEdit } from "@/db/erp";
import { fmt } from "./format";

/**
 * Patokan kadar lumpur pasir (uji gelas ukur / botol di gerbang):
 * ≤ 5% = pasir bagus, 5–10% = masih diterima, > 10% = melebihi batas maksimal.
 */
export const GOOD_SILT_PERCENT = 5;
export const MAX_SILT_PERCENT = 10;

const round2 = (value: number) => Math.round(value * 100) / 100;

export type SiltLevel = "bagus" | "cukup" | "lewat";

export function siltLevel(percent: number, max = MAX_SILT_PERCENT): SiltLevel {
  const value = round2(percent);
  return value <= GOOD_SILT_PERCENT ? "bagus" : value <= max ? "cukup" : "lewat";
}

export const SILT_LEVEL_LABELS: Record<SiltLevel, string> = {
  bagus: `Bagus (≤ ${GOOD_SILT_PERCENT}%)`,
  cukup: `Masih diterima (${GOOD_SILT_PERCENT}–${MAX_SILT_PERCENT}%)`,
  lewat: `Melebihi batas maks ${MAX_SILT_PERCENT}%`,
};

/** Kalimat hasil sesuai patokan: ≤5% bagus, ≤ batas maks masih diterima, di atasnya melebihi batas. (Dari client/lib/sandDocuments.ts.) */
export function siltVerdict(row: { siltPercent: number; maxSiltPercent: number }) {
  const level = siltLevel(row.siltPercent, row.maxSiltPercent);
  if (level === "bagus") return { level, text: `BAGUS — memenuhi patokan ≤ ${GOOD_SILT_PERCENT}%` };
  if (level === "cukup") return { level, text: `MASIH DITERIMA — di atas patokan ${GOOD_SILT_PERCENT}%, di bawah batas maks ${fmt(row.maxSiltPercent)}%` };
  return { level, text: `MELEBIHI batas kadar lumpur maks ${fmt(row.maxSiltPercent)}%` };
}

/** Keputusan akhir QC atas satu uji lumpur. */
export type SandDecision = "diterima" | "ditolak" | "diterima_bersyarat";
export const DECISION_LABELS: Record<SandDecision, string> = { diterima: "Diterima", ditolak: "Ditolak", diterima_bersyarat: "Diterima bersyarat" };

/** Asal bahan: supplier + quarry, mis. "CV Maju · Quarry Cileungsi". */
export const sourceLabel = (row: { supplier: string | null; quarry: string | null }) => [row.supplier && row.supplier !== "-" ? row.supplier : null, row.quarry ? `Quarry ${row.quarry}` : null].filter(Boolean).join(" · ") || "-";

/** Bahan baku yang datang dan diuji satpam (pasir & agregat lain). */
export const MATERIALS = ["Pasir", "Pasir badan", "Pasir kepalaan", "Abu batu", "Screening", "Split", "Lainnya"];

/** Tier bahan baku: 1 terbaik, 4 terburuk. */
export const SAND_TIERS = [1, 2, 3, 4] as const;
export type SandTier = (typeof SAND_TIERS)[number];

export const TIER_LABELS: Record<SandTier, string> = {
  1: "Bagus",
  2: "Banyak brangkal",
  3: "Banyak lumpur",
  4: "Brangkal & lumpur",
};

/** Saran tier otomatis dari kadar lumpur (> 5% = banyak lumpur) dan temuan brangkal satpam. */
export function suggestTier(siltPercent: number, hasBrangkal: boolean | null | undefined): SandTier {
  const muddy = round2(siltPercent) > GOOD_SILT_PERCENT;
  if (hasBrangkal && muddy) return 4;
  if (muddy) return 3;
  if (hasBrangkal) return 2;
  return 1;
}

/** Siapa yang mengantar pasir: armada quarry/supplier, ekspedisi pihak ketiga, atau diambil sendiri oleh armada Istana Block. */
export const DELIVERY_MODES = ["quarry", "ekspedisi", "sendiri"] as const;
export type DeliveryMode = (typeof DELIVERY_MODES)[number];

export const DELIVERY_MODE_LABELS: Record<DeliveryMode, string> = {
  quarry: "Dikirim oleh supplier / quarry",
  ekspedisi: "Ekspedisi pihak ketiga",
  sendiri: "Diambil sendiri (armada Istana Block)",
};

/** Skip uji lumpur: kondisi lumpur menurut pengamatan (tanpa uji gelas/botol). */
export const SKIP_LEVELS = ["tidak", "sedikit", "sedang"] as const;
export type SkipLevel = (typeof SKIP_LEVELS)[number];
export const SKIP_LEVEL_LABELS: Record<SkipLevel, string> = { tidak: "Tidak berlumpur", sedikit: "Lumpur sedikit", sedang: "Lumpur sedang" };

/** Penilaian kecepatan pengiriman oleh kantor (3 = terbaik). */
export const SPEED_LABELS: Record<number, string> = {
  3: "Cepat",
  2: "Standard",
  1: "Lambat",
};

/** Penilaian harga oleh Hamad Salim (3 = terbaik). */
export const PRICE_LABELS: Record<number, string> = {
  3: "Affordable",
  2: "Sedang",
  1: "Mahal",
};

/** Data impor lama menyimpan riwayat sebagai objek kosong ({}), bukan daftar: anggap belum pernah diubah. */
export const sandHistory = <T,>(value: T[] | null | undefined): T[] => (Array.isArray(value) ? value : []);

/** Riwayat "Ubah hasil" siap tampil. Baris dari app kirim berbentuk lain: at = teks ISO, by = nama, before = nilai lama (…HeightCm). */
export function sandEdits(value: unknown): (SandEdit & { byName: string | null })[] {
  return sandHistory(value as Record<string, unknown>[]).map((e) => {
    const old = (e.old ?? e.before ?? {}) as Record<string, unknown>;
    const num = (v: unknown) => (typeof v === "number" ? v : null);
    return {
      at: typeof e.at === "number" ? e.at : Math.floor((Date.parse(String(e.at ?? "")) || 0) / 1000),
      by: typeof e.by === "number" ? e.by : null,
      byName: typeof e.by === "string" ? e.by : null,
      reason: String(e.reason ?? ""),
      old: { readingUnit: String(old.readingUnit ?? ""), sandHeight: num(old.sandHeight ?? old.sandHeightCm), siltHeight: num(old.siltHeight ?? old.siltHeightCm), siltPercent: num(old.siltPercent), decision: old.decision ? String(old.decision) : null },
    };
  });
}
