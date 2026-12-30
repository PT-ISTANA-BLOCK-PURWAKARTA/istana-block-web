// Penyaringan daftar di memori (Piutang/Hutang, retur, uang muka, kartu). Tidak mengubah data.
import type { AgingDoc } from "./reports";

export const norm = (v?: string) => (v ?? "").trim().toLowerCase();
/** Cocok bila salah satu isian mengandung kata yang dicari; kosong = semua cocok. */
export const hits = (term: string, ...values: (string | null | undefined)[]) => !term || values.some((v) => (v ?? "").toLowerCase().includes(term));

type Contact = { id: string; name: string; buckets: number[]; total: number; docs: AgingDoc[] };
export type Aging = { docs: AgingDoc[]; contacts: Contact[]; totals: number[]; grand: number };

export const AGE_OPTIONS = [
  { value: "belum", label: "Belum jatuh tempo" },
  { value: "lewat", label: "Sudah lewat jatuh tempo" },
  { value: "30", label: "Lewat 1–30 hari" },
  { value: "60", label: "Lewat 31–60 hari" },
  { value: "90", label: "Lewat 61–90 hari" },
  { value: "lama", label: "Lewat > 90 hari" },
];
const bucket = (d: number) => (d <= 0 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4);
const ageOk = (age: string | undefined, b: number) => (age === "belum" ? b === 0 : age === "lewat" ? b > 0 : age === "30" ? b === 1 : age === "60" ? b === 2 : age === "90" ? b === 3 : age === "lama" ? b === 4 : true);

/** Umur piutang/hutang disaring nama atau nomor faktur dan umur; jumlahnya dihitung ulang dari faktur yang tampil. */
export function filterAging(ag: Aging, f: { q?: string; age?: string }): Aging {
  const term = norm(f.q);
  if (!term && !f.age) return ag;
  const contacts = ag.contacts.flatMap((c) => {
    const docs = c.docs.filter((d) => ageOk(f.age, bucket(d.overdue)) && hits(term, c.name, d.number));
    if (!docs.length) return [];
    const buckets = [0, 0, 0, 0, 0];
    for (const d of docs) buckets[bucket(d.overdue)] += d.open;
    return [{ ...c, docs, buckets, total: buckets.reduce((a, b) => a + b, 0) }];
  });
  const totals = [0, 1, 2, 3, 4].map((i) => contacts.reduce((a, c) => a + c.buckets[i], 0));
  return { docs: contacts.flatMap((c) => c.docs), contacts, totals, grand: totals.reduce((a, b) => a + b, 0) };
}
