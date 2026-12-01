// Buku kas IBN (CV. Istana Bangun Nusantara) — terpisah dari Proyek U-Ditch (permintaan pemilik 01/12/2026).
// Usaha IBN: sewa dump truck & crane, borongan angkut / belanja material untuk IB & pelanggan, jasa kirim.
// Akun disusun gaya Zahir (kode · nama · kelompok); data lama "REPORT CASH FLOW IBN 2026.xlsx" dipetakan ke akun ini
// (scripts/impor-ibn). Baris hijau di Excel = uang service kendaraan → akun 5-203 dan ditandai `service`.

export const IBN_ACCOUNTS = [
  { key: "kas_ibn", label: "Kas IBN (Lina)", hint: "Buku kas CV IBN yang dipegang Lina (dulu Excel LAPORAN KEUANGAN CV IBN)" },
  { key: "tf_ibn", label: "Rekening IBN (TF)", hint: "Rekening bank IBN; tarik tunai ATM memindahkan saldonya ke Kas IBN" },
] as const;
export type IbnAccount = (typeof IBN_ACCOUNTS)[number]["key"];
export const IBN_ACCOUNT_LABEL: Record<string, string> = Object.fromEntries(IBN_ACCOUNTS.map((a) => [a.key, a.label]));

export type IbnAkunGroup = "Pendapatan" | "Harga Pokok & Operasional Armada" | "Beban Umum" | "Piutang & Talangan" | "Pinjaman" | "Mutasi Kas";
/** dir: arah yang lazim. "both" = bisa masuk & keluar (kasbon, talangan, pinjaman). */
export const IBN_AKUN = [
  { code: "4-101", label: "Pendapatan Sewa Dump Truck, Crane & Angkutan", group: "Pendapatan", dir: "masuk" },
  { code: "4-102", label: "Pendapatan Borongan & Belanja Material (IB / pelanggan)", group: "Pendapatan", dir: "masuk" },
  { code: "4-103", label: "Pendapatan Tagihan Gabungan / Setelah Kontrabon", group: "Pendapatan", dir: "masuk" },
  { code: "4-104", label: "Penjualan Material & Bahan Baku (Invoice IBN)", group: "Pendapatan", dir: "masuk" },
  { code: "4-901", label: "Pendapatan Lain-lain", group: "Pendapatan", dir: "masuk" },
  { code: "5-101", label: "Pembelian Material (Pasir, Split, Screening, Abu Batu)", group: "Harga Pokok & Operasional Armada", dir: "keluar" },
  { code: "5-201", label: "Uang Jalan, Solar, Tol & Penginapan", group: "Harga Pokok & Operasional Armada", dir: "keluar" },
  { code: "5-202", label: "Ritasi, Standby & Kawal Sopir", group: "Harga Pokok & Operasional Armada", dir: "keluar" },
  { code: "5-203", label: "Service, Sparepart & Perawatan Kendaraan (uang service)", group: "Harga Pokok & Operasional Armada", dir: "keluar" },
  { code: "5-204", label: "Bongkar Muat & Sewa Alat", group: "Harga Pokok & Operasional Armada", dir: "keluar" },
  { code: "6-101", label: "Gaji, Upah, Lembur, Uang Hadir & Transport", group: "Beban Umum", dir: "keluar" },
  { code: "6-102", label: "Konsumsi & Uang Makan", group: "Beban Umum", dir: "keluar" },
  { code: "6-103", label: "Administrasi, ATK, Bank & GPS", group: "Beban Umum", dir: "keluar" },
  { code: "6-104", label: "Pajak, Surat Kendaraan & Tilang", group: "Beban Umum", dir: "keluar" },
  { code: "6-199", label: "Beban Lain-lain", group: "Beban Umum", dir: "keluar" },
  { code: "1-301", label: "Kasbon Karyawan / Sopir (keluar = kasbon, masuk = bayar kasbon)", group: "Piutang & Talangan", dir: "both" },
  { code: "1-302", label: "Talangan untuk Pihak Lain (Rumah Bandung, U-Ditch, IB)", group: "Piutang & Talangan", dir: "both" },
  { code: "2-101", label: "Pinjaman (U-Ditch, Ka Helmi, IT, IB)", group: "Pinjaman", dir: "both" },
  // Tarik tunai ATM / pindah dana: otomatis berpasangan Rekening IBN keluar → Kas IBN masuk (bukan pemasukan / biaya).
  { code: "1-101", label: "Tarik Tunai & Pindah Dana (rekening ↔ kas)", group: "Mutasi Kas", dir: "both" },
] as const satisfies readonly { code: string; label: string; group: IbnAkunGroup; dir: "masuk" | "keluar" | "both" }[];
export type IbnAkunCode = (typeof IBN_AKUN)[number]["code"];
export const IBN_AKUN_BY_CODE = Object.fromEntries(IBN_AKUN.map((a) => [a.code, a])) as Record<IbnAkunCode, (typeof IBN_AKUN)[number]>;
export const isIbnAkun = (v: string): v is IbnAkunCode => v in IBN_AKUN_BY_CODE;
export const ibnAkunLabel = (code: string | null | undefined) => (code && isIbnAkun(code) ? `${code} · ${IBN_AKUN_BY_CODE[code].label}` : "Belum ada akun");
export const ibnAkunFor = (direction: "masuk" | "keluar") => IBN_AKUN.filter((a) => a.dir === direction || a.dir === "both");
export const IBN_PICS = ["Lina", "Leni", "Ka Hamad", "Cepi"] as const;

/** Akun pembayaran invoice IBN & bahan baku IBN yang dibayar dari Kas IBN. */
export const IBN_INVOICE_AKUN: IbnAkunCode = "4-104";
export const IBN_MATERIAL_AKUN: IbnAkunCode = "5-101";

type E = { direction: string; total: number; akun: string | null };
/** Ringkasan: masuk, keluar, saldo, pendapatan, beban operasional, mutasi (kasbon / talangan / pinjaman). */
export function ibnHeadline(rows: E[]) {
  const sum = (f: (e: E) => boolean) => rows.filter(f).reduce((s, e) => s + e.total, 0);
  const grp = (e: E) => (e.akun && isIbnAkun(e.akun) ? IBN_AKUN_BY_CODE[e.akun].group : null);
  return {
    masuk: sum((e) => e.direction === "masuk" && e.akun !== "1-101"),
    keluar: sum((e) => e.direction === "keluar" && e.akun !== "1-101"),
    pendapatan: sum((e) => e.direction === "masuk" && grp(e) === "Pendapatan"),
    beban: sum((e) => e.direction === "keluar" && (grp(e) === "Harga Pokok & Operasional Armada" || grp(e) === "Beban Umum")),
    service: sum((e) => e.direction === "keluar" && e.akun === "5-203"),
    tanpaAkun: rows.filter((e) => !e.akun).length,
  };
}

/** Total per akun (masuk, keluar). */
export function ibnPerAkun(rows: E[]) {
  return IBN_AKUN.map((a) => {
    const list = rows.filter((e) => e.akun === a.code);
    return { ...a, n: list.length, masuk: list.filter((e) => e.direction === "masuk").reduce((s, e) => s + e.total, 0), keluar: list.filter((e) => e.direction === "keluar").reduce((s, e) => s + e.total, 0) };
  }).filter((a) => a.n > 0);
}
