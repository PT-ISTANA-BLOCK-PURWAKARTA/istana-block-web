// Ukuran kertas cetak invoice, surat jalan & slip gaji: A5 dimiringkan (landscape) sehingga selebar A4 (210 mm), tinggi 148 mm.
// Aturan @page hanya disisipkan di halaman cetak dokumen-dokumen itu (halaman cetak lain tetap A4); halaman bernama (page: …) tidak dipakai
// karena membuat Chrome memecah tabel ke halaman kosong.
export const A5_LANDSCAPE_CSS = "@page { size: A5 landscape; margin: 6mm; }";

export function A5Page() {
  return <style>{A5_LANDSCAPE_CSS}</style>;
}
