// Hitungan murni untuk tampilan jadwal (Hari / Minggu): hari dalam minggu, letak blok acara, bentrok jam.
import { addDays } from "@/lib/erp/util";
import { wibKey, wibTime, type EventView } from "./common";

export type CalMode = "hari" | "minggu" | "bulan";
export const DAY_MIN = 24 * 60;
/** Acara tanpa jam selesai digambar satu jam. */
const DEFAULT_MIN = 60;
/** Tinggi minimum blok supaya judul tetap terbaca & bisa diklik. */
const MIN_BLOCK = 30;

export const toMin = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const toTime = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const snap = (min: number, step = 15) => Math.round(min / step) * step;

/** Tujuh hari (mulai Senin) dari minggu yang memuat `day`. */
export function weekDays(day: string) {
  const start = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Tanggal acara lain dalam seri setelah acara acuan pindah dari tanggal `from` ke `to`: ikut bergeser sebanyak hari yang sama. */
export const shiftWith = (day: string, from: string, to: string) => addDays(day, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000));

/** Jam selesai setelah tepi bawah acara ditarik: kelipatan 15 menit, minimal 15 menit, tidak melewati hari itu. */
export const resizeEnd = (start: number, at: number) => Math.min(DAY_MIN - 15, Math.max(snap(at), snap(start + 15)));

/** Acara yang melewati tengah malam tampil di baris atas, bukan di kolom jam. */
export const isMultiDay = (e: Pick<EventView, "startAt" | "endAt">) => !!e.endAt && wibKey(e.endAt) !== wibKey(e.startAt);

export type Block<T> = { event: T; start: number; end: number; col: number; cols: number };

/** Letak acara berjam pada satu hari; yang bentrok dibagi berdampingan. */
export function layoutDay<T extends Pick<EventView, "startAt" | "endAt">>(events: T[], day: string): Block<T>[] {
  const blocks = events
    .filter((e) => !isMultiDay(e) && wibKey(e.startAt) === day)
    .map((event) => {
      const start = toMin(wibTime(event.startAt));
      const end = event.endAt ? toMin(wibTime(event.endAt)) : start + DEFAULT_MIN;
      return { event, start: Math.min(start, DAY_MIN - MIN_BLOCK), end: Math.min(Math.max(end, start + MIN_BLOCK), DAY_MIN), col: 0, cols: 1 };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let group: Block<T>[] = [];
  let groupEnd = -1;
  const close = () => { const cols = Math.max(0, ...group.map((b) => b.col)) + 1; for (const b of group) b.cols = cols; };
  for (const b of blocks) {
    if (b.start >= groupEnd) { close(); group = []; }
    let col = 0;
    while (group.some((g) => g.col === col && g.end > b.start)) col++;
    b.col = col;
    group.push(b);
    groupEnd = group.length === 1 ? b.end : Math.max(groupEnd, b.end);
  }
  close();
  return blocks;
}
