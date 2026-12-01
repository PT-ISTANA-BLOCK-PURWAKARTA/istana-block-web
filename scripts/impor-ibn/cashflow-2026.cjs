// Impor "REPORT CASH FLOW IBN 2026.xlsx" (Excel LAPORAN KEUANGAN CV IBN, sheet JANUARI–DESEMBER) ke Buku Kas IBN (ops_ibn_cash).
// Permintaan pemilik 01/12/2026: data belum punya akun → dipetakan ke akun IBN yang cocok (lib/ops/ibnCash.ts) dengan aturan
// kata kunci di bawah; baris berlatar hijau (92D050) = uang service kendaraan → akun 5-203 dan service = 1.
// Kolom Excel: KREDIT = uang MASUK, DEBIT = uang KELUAR (label terbalik). Baris SALDO AWAL / TOTAL / SISA SALDO dilewati.
// Tanggal kosong = tanggal baris sebelumnya; sheet DESEMBER bertanggal salah (November 01) → 2026-12-01.
// Pemakaian: node scripts/impor-ibn/cashflow-2026.cjs  → scripts/impor-ibn/data/cashflow-2026.sql (idempoten: source_key cf2026:<bulan>:<baris>).
const fs = require("fs");
const path = require("path");
const X = require("xlsx");
const D = path.join(__dirname, "data");
const wb = X.readFile(path.join(D, "REPORT CASH FLOW IBN 2026.xlsx"), { cellStyles: true, cellDates: true });
const M = ["JANUARI","FEBRUARI","MARET","APRIL","MEI","JUNI","JULI","AGUSTUS","SEPTEMBER","OKTOBER","NOVEMBER","DESEMBER"];
const money = (v) => { if (v == null || v === "") return 0; if (typeof v === "number") return v; const n = Number(String(v).replace(/Rp|\s|,/g, "")); return Number.isFinite(n) ? n : 0; };
const rows = [];
M.forEach((m, mi) => {
  const ws = wb.Sheets[m]; const R = X.utils.decode_range(ws["!ref"]); let hdr = -1, cols = {}, lastDate = null, stop = false;
  for (let r = R.s.r; r <= R.e.r && !stop; r++) {
    const row = []; for (let c = 0; c <= R.e.c; c++) row.push(ws[X.utils.encode_cell({ r, c })]);
    const txt = row.map((c) => (c ? String(c.v).trim() : ""));
    if (hdr < 0) { const i = txt.indexOf("TRANSAKSI"); if (i >= 0) { hdr = r; cols = { tgl: txt.findIndex((t) => /^TGL/.test(t)), trx: i, in: txt.indexOf("KREDIT"), out: txt.indexOf("DEBIT"), sal: txt.indexOf("SALDO") }; } continue; }
    const t = txt[cols.trx]; const vin = row[cols.in] ? money(row[cols.in].v) : 0, vout = row[cols.out] ? money(row[cols.out].v) : 0;
    if (/^TOTAL UANG|^SISA SALDO/i.test(t)) { stop = true; continue; }
    const d = row[cols.tgl] ? row[cols.tgl].v : null;
    if (d instanceof Date) lastDate = `2026${new Date(d.getTime() + 12 * 3600e3).toISOString().slice(4, 10)}`; // tahun salah ketik (2025) → 2026
    if (!(vin || vout) || /^SALDO AWAL/i.test(t)) continue;
    const month = String(mi + 1).padStart(2, "0");
    let date = mi === 11 ? "2026-12-01" : lastDate;
    if (!date || date.slice(5, 7) !== month) date = date && date.slice(5, 7) < month ? `2026-${month}-01` : (date ?? `2026-${month}-01`);
    const green = row.slice(1, cols.sal + 1).some((c) => c && c.s && c.s.patternType === "solid" && c.s.fgColor && c.s.fgColor.rgb === "92D050");
    rows.push({ m: mi + 1, r: r + 1, date, t, vin, vout, green });
  }
});
function cls(x){const t=x.t.toUpperCase();
 if(x.vin){
  if(/KASBON|CICIL/.test(t))return "1-301";
  if(/PINJ[AE]M|PIJAMAN/.test(t))return "2-101";
  if(/GANTI TALANG|BAYAR TALANG/.test(t))return "1-302";
  if(/JUAL|POTONG IZIN|NGEMBALI/.test(t))return "4-901";
  if(/KONTRA ?BON/.test(t)&&!/SEWA|BORONGAN|SKRINING|SCREENING/.test(t))return "4-103";
  if(/BORONGAN|BAHAN BAKU|BLNJ|BELANJA|MATERIAL|SCREENING|PASIR|SPLIT|ABU/.test(t))return "4-102";
  if(/SEWA|CRANE|DT\b|DUMP/.test(t))return "4-101";
  if(/TF DARI|BAYAR|INVOICE|TAGIHAN|TALANG|ONGKIR|KIRIM|BONGKAR|HASIL/.test(t))return "4-103";
  return "4-901";}
 if(x.green)return "5-203";
 if(/KASBON/.test(t))return "1-301";
 if(/RUMAH (PAK )?HAMAD|RUMAH BANDUNN?G|PROYEK BANDUNG|OPERASI ANAK/.test(t))return "1-302";
 if(/PINJ[AE]M|BAYAR HUTANG|BALIKIN|KEMBALIKAN/.test(t))return "2-101";
 if(/RUMAH (PAK )?HAMAD|RUMAH BANDUNN?G|PROYEK BANDUNG|OPERASI ANAK|TALANG/.test(t)&&!/BLNJ|BELANJA|SPLIT|ABU|PASIR|SKRINING|SCREENING/.test(t))return "1-302";
 if(/E-?TILANG|TILANG|PLAT NOM|STNK|BPKB|SAMSAT|\bKIR\b|PAJAK/.test(t))return "6-104";
 if(/WIJAYA|GARDAN|BEARING|KARET|HE?NGER|ROTARI|KINPEN|SLING|BENERIN|JOYAL|FLAP|NAP RODA|PTO|DERING|AS RODA|SPERPAT|PELEK|DRAKLAHER|CUCI (MOBIL|GRAND|GRAN)/.test(t))return "5-203";
 if(/NANANG|BENGKEL|STORING|EVAKUASI|MEKANIK|PERBAIKAN|BUBUT|TRACKBELT|THINNER|RELAY|KABEL|BOHLAM|\bRING\b|PELG|VELG|TEEROOD|STIKER|SERVICE|SERVIS|SPAREPART/.test(t)&&!/BLNJ|BELANJA/.test(t))return "5-203";
 if(/(ABU|SPLIT|PASIR|SCREENING|SKRINING|BATU(?! GRD| POTONG)|SEMEN)/.test(t)&&/BELI|BLNJ|BLANJA|BELANJA|BAYAR|TALANG|KIRIM|NGAMBIL|AMBIL/.test(t)&&(x.vout>=500000))return "5-101";
 if(/UANG TRANSPORT|UANG HADIR|UANG MALE?M|UANG JUMAT|OPERATOR|ONGKOS ADE|U\.? ?CUCI|UANG CUCI|UANG MALAM|TRANSPORT/.test(t))return "6-101";
 if(/STANBY|STAND ?BY|STANBYE/.test(t)&&!/\bUJ\b|SOLAR/.test(t))return "5-202";
 if(/BUKU|KALKULATOR|ATK|FOTOCOPY|PRINT|MATERAI|AMPLOP/.test(t))return "6-103";
 if(/GAJI|LEMBUR|MINGGUAN|HARIAN|UPAH|ONGKOS \d|ONGKOS [A-Z]+ \d|BONUS|THR|ONGKOS 7H|\bONGKOS\b.*\dH/.test(t))return "6-101";
 if(/BLNJ|BELANJA|BELI (PASIR|SPLIT|BATU)|SCREENING|PASIR|SPLIT|ABU BATU|BATU|SEMEN|KERAMIK|GRANIT/.test(t)&&/BLNJ|BELANJA|BAWA UANG/.test(t))return "5-101";
 if(/OLI|BAN\b|BAN |VELG|REM|SERVICE|SERVIS|SPARE|FILTER|BAUD|BAUT|AKI|KOPLING|NOTA|BENGKEL|CAT\b|TERPAL|PER\b|HANGER|LAS|ANGIN|STORING|MEKANIK|TEKNIK|PARTS?|SEAL|RADIATOR|LAMPU|KACA|SPION|WIPER|GEMUK|GREASE|DONGKRAK/.test(t))return "5-203";
 if(/\bUJ\b|UANG JALAN|SOLAR|TOL+\b|TOLL|BENSIN|NGINEP|NGINAP|PARKIR|PORTAL|TIMBANG|POLISI|DISHUB|\bKIR\b/.test(t))return /RIT|STAND/.test(t)&&!/\bUJ\b|SOLAR|TOL/.test(t)?"5-202":"5-201";
 if(/RIT|STAND ?BY|STANBYE|STANDBYE|KAWAL/.test(t))return "5-202";
 if(/BONGKAR|MUAT|SEWA/.test(t))return "5-204";
 if(/MAKAN|ROKOK|KOPI|KONSUMSI|SNACK|AQUA|MINUM/.test(t))return "6-102";
 if(/ADM|BANK|ZONA LACAK|GPS|PULSA|KUOTA/.test(t))return "6-103";
 if(/PAJAK|STNK|BPKB|SAMSAT|SIM\b/.test(t))return "6-104";
 return "6-199";}

const q = (v) => (v == null ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
const sql = ["-- Buku Kas IBN dari REPORT CASH FLOW IBN 2026.xlsx (scripts/impor-ibn/cashflow-2026.cjs)."];
const sum = {};
for (const x of rows) {
  const akun = cls(x); sum[akun] = (sum[akun] ?? 0) + 1;
  sql.push(`INSERT OR IGNORE INTO ops_ibn_cash (id, entry_date, account, direction, akun, item, pic, total, service, source_key, sort, created_by_name, updated_by_name) VALUES (${q(`cf2026-${x.m}-${x.r}`)}, ${q(x.date)}, 'kas_ibn', ${q(x.vin ? "masuk" : "keluar")}, ${q(akun)}, ${q(x.t.replace(/\s+/g, " ").slice(0, 300))}, 'Lina', ${x.vin || x.vout}, ${x.green ? 1 : 0}, ${q(`cf2026:${x.m}:${x.r}`)}, ${x.m * 10000 + x.r}, 'Impor Excel IBN 2026', 'Impor Excel IBN 2026');`);
}
fs.writeFileSync(path.join(D, "cashflow-2026.sql"), sql.join("\n") + "\n");
const masuk = rows.reduce((s, x) => s + x.vin, 0), keluar = rows.reduce((s, x) => s + x.vout, 0);
console.log({ baris: rows.length, masuk, keluar, saldo: masuk - keluar, hijau: rows.filter((x) => x.green).length }, sum);
