// Hitungan murni perbandingan pengunjung per minggu / bulan / kuartal / tahun: dipakai ringkasan /situs dan unduhan Excel.
import { addDays } from "@/lib/erp/util";
import type { HitKind } from "@/lib/siteStats";

export type DayStat = { day: string; v: number; wa: number; back: number; seen: number; other: number };
export type Metric = Exclude<keyof DayStat, "day">;
export type PeriodKind = "minggu" | "bulan" | "kuartal" | "tahun";

export const METRICS: [Metric, string][] = [["v", "Pengunjung"], ["wa", "Klik WhatsApp"], ["back", "Pengunjung kembali"], ["seen", "Halaman dibuka"], ["other", "Klik telepon & email"]];
/** Jenis periode, judul kolom, judul lembar, dan banyaknya periode di riwayat. */
export const PERIODS: { kind: PeriodKind; now: string; before: string; title: string; history: number }[] = [
  { kind: "minggu", now: "Minggu ini", before: "Minggu lalu", title: "Mingguan", history: 12 },
  { kind: "bulan", now: "Bulan ini", before: "Bulan lalu", title: "Bulanan", history: 12 },
  { kind: "kuartal", now: "Kuartal ini", before: "Kuartal lalu", title: "Kuartal", history: 8 },
  { kind: "tahun", now: "Tahun ini", before: "Tahun lalu", title: "Tahunan", history: 5 },
];
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONTHS: Record<Exclude<PeriodKind, "minggu">, number> = { bulan: 1, kuartal: 3, tahun: 12 };

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const parts = (day: string) => [Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))] as const;

/** Geser bulan; tanggal yang tidak ada (31 Feb) menjadi hari terakhir bulan itu. */
function addMonths(day: string, n: number) {
  const [y, m, d] = parts(day);
  return iso(y, m + n, Math.min(d, new Date(Date.UTC(y, m + n + 1, 0)).getUTCDate()));
}
/** Geser sebanyak n periode. */
export const shiftPeriod = (kind: PeriodKind, day: string, n: number) => (kind === "minggu" ? addDays(day, 7 * n) : addMonths(day, MONTHS[kind] * n));

export function startOf(kind: PeriodKind, day: string) {
  const [y, m] = parts(day);
  if (kind === "minggu") return addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  return iso(y, kind === "bulan" ? m : kind === "kuartal" ? m - (m % 3) : 0, 1);
}

/** "28 Des 2026", "1–29 Des 2026", "28 Des 2026 – 3 Jan 2027". */
export function rangeText(from: string, to: string) {
  const [y1, m1, d1] = parts(from);
  const [y2, m2, d2] = parts(to);
  const end = `${d2} ${BULAN[m2]} ${y2}`;
  if (from === to) return end;
  if (y1 !== y2) return `${d1} ${BULAN[m1]} ${y1} – ${end}`;
  return m1 === m2 ? `${d1}–${end}` : `${d1} ${BULAN[m1]} – ${end}`;
}

export function periodLabel(kind: PeriodKind, start: string) {
  const [y, m] = parts(start);
  if (kind === "minggu") return rangeText(start, addDays(start, 6));
  return kind === "bulan" ? `${BULAN[m]} ${y}` : kind === "kuartal" ? `Kuartal ${m / 3 + 1} ${y}` : String(y);
}

/** Baris (hari, jenis, jumlah) dari database menjadi satu baris per hari, urut tanggal. */
export function toDays(rows: { day: string; kind: string; n: number }[]): DayStat[] {
  const key: Partial<Record<string, Metric>> = { pengunjung: "v", kembali: "back", lihat: "seen", wa: "wa", telepon: "other", email: "other" } satisfies Record<HitKind, Metric>;
  const out = new Map<string, DayStat>();
  for (const r of rows) {
    const k = key[r.kind];
    if (!k) continue;
    const d = out.get(r.day) ?? { day: r.day, v: 0, wa: 0, back: 0, seen: 0, other: 0 };
    d[k] += r.n;
    out.set(r.day, d);
  }
  return [...out.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export type Total = Omit<DayStat, "day"> & { from: string; to: string };
export function sumRange(days: DayStat[], from: string, to: string): Total {
  const t: Total = { from, to, v: 0, wa: 0, back: 0, seen: 0, other: 0 };
  for (const d of days) if (d.day >= from && d.day <= to) for (const [k] of METRICS) t[k] += d[k];
  return t;
}

/**
 * Periode berjalan dibanding periode sebelumnya SAMPAI HARI YANG SAMA (Senin–Rabu lawan Senin–Rabu), supaya adil.
 * `data`: apakah periode pembanding sudah punya catatan (hitungan baru mulai pada hari pertama di `days`).
 */
export function comparePeriod(days: DayStat[], kind: PeriodKind, today: string) {
  const start = startOf(kind, today);
  const first = days[0]?.day ?? today;
  const now = sumRange(days, start, today);
  const before = sumRange(days, shiftPeriod(kind, start, -1), shiftPeriod(kind, today, -1));
  const data: "ada" | "sebagian" | "belum" = before.to < first ? "belum" : before.from < first ? "sebagian" : "ada";
  return { now, before, data, nowPartial: start < first, first };
}

/** Periode-periode terakhir, terbaru dulu, hanya yang sudah punya catatan. */
export function periodHistory(days: DayStat[], kind: PeriodKind, today: string, count: number) {
  const first = days[0]?.day;
  if (!first) return [];
  const start = startOf(kind, today);
  return Array.from({ length: count }, (_, i) => shiftPeriod(kind, start, -i))
    .map((from) => ({ label: periodLabel(kind, from), ...sumRange(days, from, addDays(shiftPeriod(kind, from, 1), -1)) }))
    .filter((p) => p.to >= first);
}

/** Klik WA per pengunjung, 0–1; null bila belum ada pengunjung. */
export const waRate = (t: Pick<Total, "v" | "wa">) => (t.v ? t.wa / t.v : null);
/** Perubahan relatif; null bila pembandingnya nol. */
export const change = (now: number, before: number) => (before ? (now - before) / before : null);
