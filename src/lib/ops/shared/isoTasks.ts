import type { IsoCode } from "./isoForms";

export type IsoTask = {
  id: string; code: IsoCode; judul: string; pjId: number; pj: string; catatan: string;
  /** YYYY-MM-DD (WIB). */ target: string; open: boolean; selesai: string; late: boolean; eventId: string | null; createdBy: number | null;
};

export const dmy = (day: string) => day.split("-").reverse().join("/");
export const taskLate = (open: boolean, target: string, today: string) => open && target < today;

/** Isi awal pesan pengingat; "@Nama" menandai penanggung jawab di percakapan. */
export const taskReminder = (t: Pick<IsoTask, "code" | "judul" | "pj" | "target" | "late">) =>
  `Pengingat${t.pj ? ` @${t.pj}` : ""}: ${t.judul} (${t.code}), target ${dmy(t.target)}${t.late ? ", sudah lewat target" : ""}.`;

/** Form yang wajib terisi tiap periode: selama kosong dihitung sebagai pekerjaan open. */
export const MUST_FILL: Partial<Record<IsoCode, { judul: string; note: string }>> = {
  "F-IB-05": { judul: "Isi monitoring lingkungan (pH air, suhu, kelembaban)", note: "Belum ada pengukuran pH air, suhu, dan kelembaban pada periode ini." },
};

/** Tanda open di kartu form: jumlah pekerjaan open, atau "Open" bila form wajib masih kosong. */
export function openLabel(code: IsoCode, count: number, tasks: readonly IsoTask[]) {
  const n = tasks.filter((t) => t.open && t.code === code).length;
  return n ? `${n} open` : MUST_FILL[code] && !count ? "Open" : "";
}
