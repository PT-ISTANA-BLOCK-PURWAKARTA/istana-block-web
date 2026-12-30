// Kertas cetak setengah A4 (invoice, surat jalan, form F-IB, slip gaji): kertas A5 dimasukkan MELEBAR ke printer (lebar 210 mm, tinggi 148 mm).
// Halaman dikirim ke printer sebagai A4 tegak dan isinya hanya di 148 mm teratas, sama dengan app kirim: printer tidak memutar isinya, dan kop keluar
// lebih dulu (foto pemilik 30/12/2026: "A5 landscape" membuat driver Epson mencetak di tengah A4 mendatar sehingga sisi kiri terpotong).
// Komentar "lembar size: A5 landscape" di CSS dibaca paperOf() (lib/pagePdf): pratinjau & Unduh PDF tetap seukuran A5.
// margin 0 juga menghilangkan judul & alamat situs yang dicetak browser. Halaman bernama (page: …) tidak dipakai (Chrome memecah tabel ke halaman kosong).
export const A5_SHEET_CSS = "/* lembar size: A5 landscape */ @page { size: A4 portrait; margin: 0; }";

export function A5Page() {
  return <style>{A5_SHEET_CSS}</style>;
}
