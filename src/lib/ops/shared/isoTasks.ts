import { addDays, type IsoCode, type IsoValues } from "./isoForms";

/** Jenis pekerjaan. Selain "pekerjaan" = jadwal mesin (F-IB-06): saat selesai, tercatat di form F-IB-06. */
export const TASK_KINDS = ["maintenance", "cetakan", "kalibrasi", "pekerjaan"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];
export const KIND_LABEL: Record<TaskKind, string> = { maintenance: "Maintenance mesin", cetakan: "Penggantian cetakan", kalibrasi: "Kalibrasi alat ukur", pekerjaan: "Pekerjaan lain" };
export const kindOf = (v: unknown): TaskKind => (TASK_KINDS.includes(v as TaskKind) ? (v as TaskKind) : "pekerjaan");
/** Jadwal mesin/alat: punya nama mesin, bisa berulang, dan masuk F-IB-06. */
export const isService = (k: TaskKind) => k !== "pekerjaan";
export const SERVICE_FORM: IsoCode = "F-IB-06";
/** Warna & saringan di kalender. */
export const eventTypeOf = (k: TaskKind) => (k === "kalibrasi" ? "maintenance" : k);
export const REPEAT_OPTIONS: [number, string][] = [[0, "Tidak berulang"], [7, "Tiap 7 hari"], [14, "Tiap 14 hari"], [30, "Tiap 30 hari"], [90, "Tiap 90 hari"], [180, "Tiap 180 hari"], [365, "Tiap 365 hari"]];
export const moldTitle = (from: string, to: string) => (from ? `Ganti cetakan ${from} ke ${to}` : `Ganti cetakan ke ${to}`);

export type IsoTask = {
  id: string; code: IsoCode; judul: string; pjId: number; pj: string; catatan: string;
  /** YYYY-MM-DD (WIB). */ target: string; open: boolean; selesai: string; late: boolean; eventId: string | null; createdBy: number | null;
  jenis: TaskKind; mesin: string; /** Khusus penggantian cetakan. */ dari: string; ke: string;
  /** Berulang tiap sekian hari setelah selesai; 0 = sekali. */ ulang: number; pelaksana: string;
  /** Baris F-IB-06 yang diperbarui saat selesai. */ recordId: string;
};

export const dmy = (day: string) => day.split("-").reverse().join("/");
export const taskLate = (open: boolean, target: string, today: string) => open && target < today;
/** Judul lengkap: jadwal mesin didahului nama mesinnya. */
export const taskTitle = (t: Pick<IsoTask, "judul" | "mesin">) => (t.mesin ? `${t.mesin}: ${t.judul}` : t.judul);
/** Halaman ubah pekerjaan / jadwal mesin. */
export const taskEditUrl = (id: string) => `/operasional/kalender/pekerjaan?id=${id}`;

/** Isi awal pesan pengingat; "@Nama" menandai penanggung jawab di percakapan. */
export const taskReminder = (t: Pick<IsoTask, "code" | "judul" | "mesin" | "pj" | "target" | "late">) =>
  `Pengingat${t.pj ? ` @${t.pj}` : ""}: ${taskTitle(t)} (${t.code}), target ${dmy(t.target)}${t.late ? ", sudah lewat target" : ""}.`;

/** Tanggal jadwal berikutnya, atau null bila hanya sekali. */
export const nextTarget = (done: string, repeat: number) => (repeat > 0 ? addDays(done, Math.round(repeat)) : null);

/** Isi baris F-IB-06 setelah jadwal mesin selesai; kolom lain pada baris lama (kode alat, sertifikat, …) dipertahankan. */
export function serviceValues(t: Pick<IsoTask, "jenis" | "judul" | "mesin" | "ulang" | "pelaksana" | "catatan">, old: IsoValues | undefined, done: string, by: string): IsoValues {
  const pelaksana = t.pelaksana === "Vendor" ? "Vendor" : "Internal";
  return {
    kode: null, sertifikat: null, ...old,
    nama: t.mesin, jenis: t.jenis === "kalibrasi" ? "Kalibrasi" : "Maintenance", pekerjaan: t.judul, frekuensi: t.ulang, terakhir: done, pelaksana,
    keterangan: t.catatan || old?.keterangan || null, ketSelesai: `Selesai ${dmy(done)} oleh ${by} (${pelaksana})`,
  };
}

/** Form yang wajib terisi tiap periode: selama kosong dihitung sebagai pekerjaan open. */
export const MUST_FILL: Partial<Record<IsoCode, { judul: string; note: string }>> = {
  "F-IB-05": { judul: "Isi monitoring lingkungan (pH air, suhu, kelembaban)", note: "Belum ada pengukuran pH air, suhu, dan kelembaban pada periode ini." },
};

/** Tanda open di kartu form: jumlah pekerjaan open, atau "Open" bila form wajib masih kosong. */
export function openLabel(code: IsoCode, count: number, tasks: readonly IsoTask[]) {
  const n = tasks.filter((t) => t.open && t.code === code).length;
  return n ? `${n} open` : MUST_FILL[code] && !count ? "Open" : "";
}
