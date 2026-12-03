// Urai laporan PDF Zahir (teks, bukan gambar) untuk modul Banding Zahir (permintaan pemilik 03/12/2026).
// PDF dibaca di peramban dengan pdf.js → baris teks (posisi y sama = satu baris, urut x) → jenis laporan dikenali dari judul.
// Didukung:
//  - "Piutang Usaha Per Pelanggan - Rincian"  → sisa piutang per faktur
//  - "Hutang Usaha Per Pemasok - Rincian"     → sisa hutang per faktur
//  - "Neraca Saldo" / "Neraca" / "Buku Besar" → saldo per kode akun (baris "kode nama angka")
// Fungsi di sini murni (tanpa pdf.js) supaya bisa dipakai & diuji di server maupun peramban.

export type PdfItem = { str: string; x: number; y: number; w: number };
export type ZahirKind = "piutang" | "hutang" | "akun";
export type ZahirDocRow = { code: string; name: string; date: string; due: string; tp: string; ref: string; open: number };
/** dk: baris dua kolom (Debit & Kredit) → balance = debit − kredit; selain itu saldo menurut sisi normal akun. */
export type ZahirAccRow = { code: string; name: string; balance: number; dk: boolean };
export type ZahirReport =
  | { kind: "piutang" | "hutang"; title: string; asOf: string | null; rows: ZahirDocRow[] }
  | { kind: "akun"; title: string; asOf: string | null; rows: ZahirAccRow[] };

/** Susun potongan teks satu halaman menjadi baris: y berdekatan (±3pt) satu baris, diurut x, spasi bila ada celah. */
export function itemsToLines(items: PdfItem[]): string[] {
  const sorted = items.filter((i) => i.str.trim() !== "").sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PdfItem[][] = [];
  for (const it of sorted) {
    const row = rows.find((r) => Math.abs(r[0].y - it.y) <= 3);
    if (row) row.push(it);
    else rows.push([it]);
  }
  return rows
    .sort((a, b) => b[0].y - a[0].y)
    .map((r) => {
      r.sort((a, b) => a.x - b.x);
      let line = "";
      let end = -Infinity;
      for (const it of r) {
        line += (line && it.x - end > 1.5 ? " " : "") + it.str;
        end = it.x + it.w;
      }
      return line.replace(/\s+/g, " ").trim();
    });
}

const MONTHS: Record<string, string> = { januari: "01", februari: "02", maret: "03", april: "04", mei: "05", juni: "06", juli: "07", agustus: "08", september: "09", oktober: "10", november: "11", desember: "12" };
const isoDmy = (d: string) => { const [a, b, c] = d.split("/"); return `${c.length === 2 ? `20${c}` : c}-${b}-${a}`; };
const num = (s: string) => { const neg = /^\(.*\)$/.test(s) || s.startsWith("-"); const n = Number(s.replace(/[(),\s-]/g, "")); return neg ? -n : n; };
const AMT = String.raw`\(?-?[\d,]+\.\d\d\)?`;

/** Tanggal laporan: "Sabtu, 28 November 2026" atau "28 November 2026" (tanggal terakhir di judul periode). */
function reportDate(lines: string[]): string | null {
  for (const l of lines.slice(0, 12)) {
    const all = [...l.matchAll(/(\d{1,2}) (Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember) (\d{4})/gi)];
    const m = all.at(-1);
    if (m && /,|-|s\.?d/i.test(l)) return `${m[3]}-${MONTHS[m[2].toLowerCase()]}-${m[1].padStart(2, "0")}`;
  }
  for (const l of lines.slice(0, 6)) {
    const m = l.match(/(\d{1,2}) (Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember),? (\d{4})/i);
    if (m) return `${m[3]}-${MONTHS[m[2].toLowerCase()]}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

export function parseZahirReport(lines: string[]): ZahirReport | null {
  const head = lines.slice(0, 10).join(" ");
  const asOf = reportDate(lines);
  const ar = /Piutang Usaha.*Rincian/i.test(head);
  const ap = /Hutang Usaha.*Rincian/i.test(head);
  if (ar || ap) {
    const rows: ZahirDocRow[] = [];
    let party: { name: string; code: string } | null = null;
    const docRe = new RegExp(String.raw`^(\d{2}\/\d{2}\/\d{2,4})\s+(\d{2}\/\d{2}\/\d{2,4})\s+([A-Z]{2,3})\s+(\S+)\s+(?:IDR\s+)?(${AMT})`);
    for (const l of lines) {
      const p = l.match(/^(.+?) \| (\S+?) ?\(IDR\)$/);
      if (p) { party = { name: p[1].trim(), code: p[2].trim() }; continue; }
      const d = l.match(docRe);
      if (party && d) rows.push({ code: party.code, name: party.name, date: isoDmy(d[1]), due: isoDmy(d[2]), tp: d[3], ref: d[4], open: num(d[5]) });
    }
    return { kind: ar ? "piutang" : "hutang", title: ar ? "Piutang Usaha Per Pelanggan - Rincian" : "Hutang Usaha Per Pemasok - Rincian", asOf, rows };
  }
  if (/Neraca|Buku Besar|Saldo Akun|Trial Balance/i.test(head)) {
    const rows: ZahirAccRow[] = [];
    const re = new RegExp(String.raw`^(\d{3}-\d{2,3})\s+(.+?)\s+(${AMT})(?:\s+(${AMT}))?\s*$`);
    for (const l of lines) {
      const m = l.match(re);
      if (!m) continue;
      // Dua angka = kolom Debit & Kredit (saldo = debit − kredit); satu angka = saldo.
      const balance = m[4] !== undefined ? num(m[3]) - num(m[4]) : num(m[3]);
      rows.push({ code: m[1], name: m[2].trim(), balance, dk: m[4] !== undefined });
    }
    return { kind: "akun", title: head.match(/Neraca Saldo|Neraca|Buku Besar|Saldo Akun|Trial Balance/i)?.[0] ?? "Saldo akun", asOf, rows };
  }
  return null;
}

/** Nomor faktur untuk dicocokkan: "SJ 00000378" / "SJ/00000378" / "00000378" → "378". */
export const refKey = (ref: string) => ref.replace(/^.*[\/:\s]/, "").replace(/^0+(?=\d)/, "").toUpperCase();
