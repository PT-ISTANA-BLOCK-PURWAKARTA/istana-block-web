// Filter rentang tanggal daftar dokumen (?dari=yyyy-mm-dd&sampai=yyyy-mm-dd), ditampilkan DD/MM/YYYY lewat TanggalInput.
// Tautan lama ?bulan=yyyy-mm tetap jalan: diubah menjadi tanggal 1 s.d. akhir bulan itu.
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function dateRange(sp: { dari?: string; sampai?: string; bulan?: string }) {
  let dari = ISO.test(sp.dari ?? "") ? sp.dari! : "";
  let sampai = ISO.test(sp.sampai ?? "") ? sp.sampai! : "";
  if (!dari && !sampai && /^\d{4}-\d{2}$/.test(sp.bulan ?? "")) {
    const [y, m] = sp.bulan!.split("-").map(Number);
    dari = `${sp.bulan}-01`;
    sampai = `${sp.bulan}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
  }
  if (dari && sampai && dari > sampai) [dari, sampai] = [sampai, dari];
  return { dari, sampai };
}

/** Batas waktu WIB untuk kolom timestamp: [awal hari `dari`, awal hari setelah `sampai`). */
export function dateBounds({ dari, sampai }: { dari: string; sampai: string }) {
  const from = dari ? new Date(`${dari}T00:00:00+07:00`) : undefined;
  const to = sampai ? new Date(new Date(`${sampai}T00:00:00+07:00`).getTime() + 86_400_000) : undefined;
  return { from, to };
}
