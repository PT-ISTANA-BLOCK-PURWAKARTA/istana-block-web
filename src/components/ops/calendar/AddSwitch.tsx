import Link from "next/link";

/** Pilih isian: acara (rapat/training) atau pekerjaan & jadwal mesin; tanggal & jam yang diklik ikut terbawa. */
export function AddSwitch({ active, tanggal, jam, selesai }: { active: "acara" | "pekerjaan"; tanggal: string; jam?: string; selesai?: string }) {
  const q = new URLSearchParams({ tanggal, ...(jam ? { jam } : {}), ...(selesai ? { selesai } : {}) });
  return (
    <nav className="seg" aria-label="Yang ditambahkan">
      <Link href={`/operasional/kalender/baru?${q}`} aria-current={active === "acara" ? "page" : undefined}>Rapat / training</Link>
      <Link href={`/operasional/kalender/pekerjaan?${q}`} aria-current={active === "pekerjaan" ? "page" : undefined}>Maintenance / pekerjaan</Link>
    </nav>
  );
}
