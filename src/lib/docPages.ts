// Buku kerja ExcelJS → lembar kertas A4 (HTML) di dalam dokumen iframe, untuk pratinjau, cetak & PDF.
// Isi PDF = isi Excel: kop, lebar kolom, warna, garis, dan format angkanya dibaca dari buku kerja yang sama.
import type { Border, Cell, Workbook, Worksheet } from "exceljs";
import { footerParts, valueText } from "@/lib/docFormat";
import { loadPdfLibs } from "@/lib/pagePdf";
import { FOOTER_TEXT } from "@/lib/styledExcel";

export const LAND = { w: 1123, h: 794 }, PORT = { w: 794, h: 1123 };
/** Setengah A4 (210 × 148 mm) seperti invoice & surat jalan, dicetak di setengah atas halaman A4 tegak (lihat A5Page.tsx): ditata selebar yang tabelnya perlukan, lalu diperkecil ke 210 mm. */
const HALF = { w: 794, h: 559 };
/** Lembar yang sangat panjang (mis. jurnal setahun) dipotong di pratinjau; Excel tetap lengkap. */
export const MAX_ROWS = 2000;

export const PAGE_CSS = `
*{box-sizing:border-box}html,body{margin:0;background:#e2e8f0}body{padding:12px 0;font-family:Arial,Helvetica,sans-serif;color:#000}
.pg{position:relative;margin:0 auto 14px;background:#fff;padding:28px 30px 36px;box-shadow:0 1px 5px rgba(0,0,0,.25);overflow:hidden}
.pg.land{width:${LAND.w}px;height:${LAND.h}px}.pg.port{width:${PORT.w}px;height:${PORT.h}px}.pg.tall{height:auto!important}
.pg{z-index:0}.pg>.wm{position:absolute;z-index:2;pointer-events:none;left:50%;top:50%;height:380px;transform:translate(-50%,-50%);opacity:.18}.pg.half>.wm{height:48%}.pg.half .ft{bottom:20px}.pg.tall>.wm{top:397px}
.tb{position:relative}.tb img{position:absolute}table{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:0}
td{padding:2px 4px;overflow-wrap:break-word;word-break:normal;white-space:pre-wrap;border:0 solid #000;line-height:1.22}
.ft{position:absolute;left:30px;right:30px;bottom:12px;display:flex;justify-content:space-between;gap:12px;font-size:9.5px;color:#333}
@page land{size:A4 landscape;margin:0}@page port{size:A4 portrait;margin:0}@page half{size:A4 portrait;margin:0}
@media print{html,body{background:#fff;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.pg{margin:0;box-shadow:none;break-after:page}.pg:last-child{break-after:auto}.pg.land{page:land;width:297mm;height:209mm}.pg.port{page:port;width:210mm;height:296mm}.pg.half{page:half;zoom:var(--k)}.pg.tall{height:auto}}
`;

const LINE: Record<string, string> = { thin: "1px solid", hair: "1px solid", medium: "2px solid", thick: "3px solid", double: "3px double", dotted: "1px dotted", dashed: "1px dashed" };
const color = (c?: { argb?: string }) => (c?.argb ? `#${c.argb.slice(-6)}` : undefined);
const line = (b?: Partial<Border>) => (b?.style ? `${LINE[b.style] ?? "1px solid"} ${color(b.color) ?? "#000"}` : "");
const columnName = (n: number): string => (n > 26 ? columnName(Math.floor((n - 1) / 26)) : "") + String.fromCharCode(65 + ((n - 1) % 26));
const columnNumber = (s: string) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);

type Span = { rows: number; cols: number };
function readMerges(sheet: Worksheet) {
  const masters = new Map<string, Span>(), covered = new Set<string>();
  for (const ref of (sheet.model as unknown as { merges?: string[] }).merges ?? []) {
    const m = ref.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
    if (!m) continue;
    const c1 = columnNumber(m[1]), r1 = Number(m[2]), c2 = columnNumber(m[3]), r2 = Number(m[4]);
    masters.set(m[1] + m[2], { rows: r2 - r1 + 1, cols: c2 - c1 + 1 });
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (r !== r1 || c !== c1) covered.add(columnName(c) + r);
  }
  return { masters, covered };
}

/** `flex` = ukuran huruf mengikuti --s, supaya tabel lebar bisa dipaskan ke kertas. */
function fillCell(td: HTMLTableCellElement, cell: Cell, scale: number, flex = false) {
  const size = (pt: number) => flex ? `calc(${(pt * (96 / 72)).toFixed(2)}px * var(--s))` : `${Math.max(6.5, pt * (96 / 72) * scale).toFixed(2)}px`;
  const font = cell.font ?? {}, align = cell.alignment ?? {};
  const value = cell.value as { richText?: { text: string; font?: Cell["font"] }[] } | null;
  if (value && typeof value === "object" && value.richText) {
    for (const run of value.richText) {
      const span = td.ownerDocument.createElement("span");
      span.textContent = run.text;
      span.style.fontSize = size(run.font?.size ?? font.size ?? 10);
      if (run.font?.bold) span.style.fontWeight = "700";
      if (run.font?.color) span.style.color = color(run.font.color) ?? "";
      td.appendChild(span);
    }
  } else td.textContent = valueText(cell.value, cell.numFmt);
  td.style.fontSize = size(font.size ?? 10);
  if (font.bold) td.style.fontWeight = "700";
  if (font.italic) td.style.fontStyle = "italic";
  const ink = color(font.color);
  if (ink) td.style.color = ink;
  const fill = cell.fill as { type?: string; fgColor?: { argb?: string } } | undefined;
  if (fill?.type === "pattern" && color(fill.fgColor)) td.style.background = color(fill.fgColor)!;
  const numeric = typeof cell.value === "number" || cell.value instanceof Date || typeof (cell.value as { result?: unknown } | null)?.result === "number";
  if (numeric) td.style.whiteSpace = "nowrap";
  else if (/\S{19}/.test(td.textContent ?? "")) td.style.overflowWrap = "anywhere"; // tautan panjang
  td.style.textAlign = align.horizontal && /left|center|right/.test(align.horizontal) ? align.horizontal : numeric ? "right" : "left";
  td.style.verticalAlign = align.vertical === "top" || align.vertical === "middle" ? align.vertical : "bottom";
}

export type Rendered = { sheets: { name: string; page: HTMLElement }[]; pages: HTMLElement[]; cut: string[] };

/** Isi `doc` dengan lembar-lembar kertas dari buku kerja: A4, atau setengah A4 bila `half`. */
export function renderPages(doc: Document, workbook: Workbook, half = false): Rendered {
  doc.body.replaceChildren();
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "") => Object.assign(doc.createElement(tag), cls ? { className: cls } : {});
  const out: Rendered = { sheets: [], pages: [], cut: [] };
  const today = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Jakarta" });

  for (const sheet of workbook.worksheets) {
    if (sheet.state && sheet.state !== "visible") continue;
    let rowCount = 0, colCount = 0;
    sheet.eachRow((row, r) => row.eachCell((cell, c) => { if (cell.value !== null && cell.value !== undefined) { rowCount = Math.max(rowCount, r); colCount = Math.max(colCount, c); } }));
    if (!rowCount) continue;
    if (rowCount > MAX_ROWS) { out.cut.push(sheet.name); rowCount = MAX_ROWS; }
    const { masters, covered } = readMerges(sheet);
    for (const [ref, span] of masters) { const m = ref.match(/^([A-Z]+)(\d+)$/)!; if (Number(m[2]) <= rowCount) colCount = Math.max(colCount, columnNumber(m[1]) + span.cols - 1); }

    const widths = Array.from({ length: colCount }, (_, i) => (sheet.getColumn(i + 1).width ?? 9) * 7 + 5);
    const total = widths.reduce((a, b) => a + b, 0);
    const land = half || sheet.pageSetup.orientation === "landscape" || (!sheet.pageSetup.orientation && total > 760);
    const halfWidth = Math.round(Math.min(LAND.w, Math.max(HALF.w, total * 0.8 + 60)));
    const size = half ? { w: halfWidth, h: Math.floor((halfWidth * HALF.h) / HALF.w) - 1 } : land ? LAND : PORT, room = size.w - 60;
    const scale = Math.min(1, Math.max(0.58, room / total));
    const title = sheet.pageSetup.printTitlesRow?.match(/^\$?(\d+):\$?(\d+)$/);
    // Kop & judul (di atas tabel) tetap terbaca walau tabelnya lebar sehingga hurufnya mengecil.
    const scaleAt = (row: number) => (title && row < Number(title[1]) ? Math.max(scale, 0.88) : scale);

    const flex = !!title && (half || scale < 1), flexAt = (row: number) => flex && row >= Number(title![1]);
    let flexScale = half ? 0.94 : scale;

    const makePage = (share: number[]) => {
      const page = el("section", `pg ${half ? "half" : land ? "land" : "port"}`), box = el("div", "tb"), table = el("table"), group = el("colgroup"), body = el("tbody");
      if (half) { page.style.width = `${size.w}px`; page.style.height = `${size.h}px`; page.style.setProperty("--k", String(HALF.w / size.w)); }
      if (flex) page.style.setProperty("--s", flexScale.toFixed(3));
      for (const part of share) { const col = el("col"); col.style.width = `${(part * 100).toFixed(3)}%`; group.appendChild(col); }
      table.appendChild(group);
      table.appendChild(body);
      box.appendChild(table);
      page.appendChild(box);
      doc.body.appendChild(page);
      return { page, box, table, body };
    };

    let share = widths.map((w) => w / total);
    const first = makePage(share);
    first.table.style.tableLayout = "auto";
    first.page.classList.add("tall");
    const rows: HTMLTableRowElement[] = [], probe: (HTMLElement | undefined)[] = [];
    let block = 0; // baris yang masih terikat sel gabungan ke bawah tidak dipisah halaman
    const glued = new Set<number>();
    for (let r = 1; r <= rowCount; r++) {
      const tr = el("tr"), row = sheet.getRow(r);
      if (flexAt(r)) tr.style.height = `calc(${row.number > Number(title![2]) ? 18 : ((row.height || 14) * (96 / 72)).toFixed(1)}px * var(--s))`;
      else if (row.height) tr.style.height = `${(row.height * (96 / 72) * scaleAt(r)).toFixed(1)}px`;
      else tr.style.height = `${(14 * scale).toFixed(1)}px`;
      for (let c = 1; c <= colCount; c++) {
        const ref = columnName(c) + r;
        if (covered.has(ref)) continue;
        const cell = row.getCell(c), td = el("td"), span = masters.get(ref) ?? { rows: 1, cols: 1 };
        if (span.cols > 1) td.colSpan = Math.min(span.cols, colCount - c + 1);
        if (span.rows > 1) { td.rowSpan = Math.min(span.rows, rowCount - r + 1); block = Math.max(block, r + span.rows - 1); }
        fillCell(td, cell, scaleAt(r), flexAt(r));
        if (span.cols === 1) probe[c - 1] ??= td;
        // Garis bersama dua sel digambar sekali saja: kanan & bawah selalu, kiri & atas hanya bila tetangganya tidak punya.
        const end = sheet.getCell(r + span.rows - 1, c + span.cols - 1);
        td.style.borderRight = line(end.border?.right);
        td.style.borderBottom = line(end.border?.bottom);
        if (c === 1 || !row.getCell(c - 1).border?.right?.style) td.style.borderLeft = line(cell.border?.left);
        if (r === 1 || !sheet.getCell(r - 1, c).border?.bottom?.style) td.style.borderTop = line(cell.border?.top);
        tr.appendChild(td);
      }
      if (r < block) glued.add(r);
      rows.push(tr);
      first.body.appendChild(tr);
    }

    // Huruf tabel lebar dikecilkan sampai semua kolom muat selebar kertas (setengah A4 mulai dari ukuran besar).
    while (flex && flexScale > 0.58 && first.table.getBoundingClientRect().width > room + 1) {
      flexScale -= 0.04;
      first.page.style.setProperty("--s", flexScale.toFixed(3));
    }

    // Kolom dibagi ulang oleh browser supaya tanggal, angka & kata tidak terpotong, lalu dikunci agar sama di semua halaman.
    if (probe.filter(Boolean).length === colCount) {
      const real = probe.map((td) => td!.getBoundingClientRect().width), sum = real.reduce((a, b) => a + b, 0);
      share = real.map((w) => w / sum);
      first.table.querySelectorAll("col").forEach((col, i) => { col.style.width = `${(share[i] * 100).toFixed(3)}%`; });
    }
    first.table.style.tableLayout = "fixed";
    // Printer menggambar huruf & garis kecil sedikit lebih lebar daripada layar: beri kelonggaran supaya kata & baris tidak terpotong.
    if (flex) { flexScale -= 0.05; first.page.style.setProperty("--s", flexScale.toFixed(3)); }

    // Logo & gambar lain: posisi dari jangkar Excel (kolom/baris pecahan).
    const boxTop = first.box.getBoundingClientRect().top;
    for (const image of sheet.getImages()) {
      const media = workbook.getImage(Number(image.imageId)) as { base64?: string; buffer?: ArrayBuffer; extension?: string } | undefined;
      const range = image.range as unknown as { tl?: { col: number; row: number }; ext?: { width: number; height: number } };
      if (!media?.base64 || !range.tl || !range.ext) continue;
      const img = el("img"), col = Math.floor(range.tl.col), at = rows[Math.floor(range.tl.row)];
      const x = share.slice(0, col).reduce((a, b) => a + b, 0) * room + 6, size = scaleAt(Math.floor(range.tl.row) + 1);
      img.src = media.base64.startsWith("data:") ? media.base64 : `data:image/${media.extension};base64,${media.base64}`;
      img.style.cssText = `left:${x.toFixed(1)}px;top:${((at?.getBoundingClientRect().top ?? boxTop) - boxTop + 6 * size).toFixed(1)}px;width:${range.ext.width * size}px;height:${range.ext.height * size}px`;
      first.box.appendChild(img);
    }

    // Bagi baris ke halaman; baris judul tabel (printTitlesRow) diulang di tiap halaman.
    const heads = title ? rows.slice(Number(title[1]) - 1, Number(title[2])) : [];
    const heights = rows.map((tr) => tr.getBoundingClientRect().height * (flex ? 1.05 : 1));
    const headHeight = heads.reduce((sum, tr) => sum + heights[rows.indexOf(tr)], 0);
    const limit = size.h - 28 - 40;
    const pages = [first.page];
    let used = first.box.getBoundingClientRect().top - first.page.getBoundingClientRect().top - 28, body = first.body;
    for (let i = 0; i < rows.length; ) {
      let end = i + 1;
      while (glued.has(end)) end++;
      const need = heights.slice(i, end).reduce((a, b) => a + b, 0);
      const repeat = title && i >= Number(title[2]) ? headHeight : 0;
      if (used + need > limit && used > repeat + 1) {
        const next = makePage(share);
        pages.push(next.page);
        body = next.body;
        for (const tr of repeat ? heads : []) body.appendChild(tr.cloneNode(true));
        used = repeat;
      }
      if (body !== first.body) for (let k = i; k < end; k++) body.appendChild(rows[k]);
      used += need;
      if (used > limit) pages[pages.length - 1].dataset.tall = "1"; // satu baris lebih tinggi dari kertas
      i = end;
    }
    first.page.classList.remove("tall");
    const mark = first.box.querySelector("img")?.src;
    pages.forEach((page, i) => {
      if (mark) page.insertBefore(Object.assign(el("img", "wm"), { src: mark, alt: "" }), page.firstChild);
      if (page.dataset.tall) page.classList.add("tall");
      const foot = el("div", "ft"), parts = footerParts(sheet.headerFooter?.oddFooter || `&L${FOOTER_TEXT}&CHalaman &P dari &N&RDicetak &D`, i + 1, pages.length, today);
      for (const text of parts) { const span = el("span"); span.textContent = text; foot.appendChild(span); }
      page.appendChild(foot);
    });
    out.sheets.push({ name: sheet.name, page: first.page });
    out.pages.push(...pages);
  }
  if (!out.pages.length) {
    const page = el("section", "pg land");
    page.textContent = "Tidak ada data.";
    doc.body.appendChild(page);
    out.pages.push(page);
  }
  return out;
}

/** Lembar yang sudah tampil → PDF (satu halaman per lembar). */
export async function pagesToPdf(pages: HTMLElement[], fileName: string, onPage: (n: number) => void) {
  const { html2canvas, jspdf } = await loadPdfLibs();
  const ratio = pages.length > 12 ? 1.6 : 2;
  let pdf: InstanceType<typeof jspdf.jsPDF> | null = null;
  for (const [i, page] of pages.entries()) {
    onPage(i + 1);
    const half = page.classList.contains("half"), land = half || page.classList.contains("land"), format = half ? "a5" : "a4", w = land && !half ? 297 : 210, h = half ? 148 : land ? 210 : 297;
    const shot = await html2canvas(page, { scale: ratio, backgroundColor: "#ffffff", logging: false, windowWidth: LAND.w + 40, ignoreElements: (node: Element) => node !== page && node.classList.contains("pg"), onclone: (_: Document, copy: HTMLElement) => { copy.style.boxShadow = "none"; } });
    if (pdf) pdf.addPage(format, land ? "landscape" : "portrait");
    else pdf = new jspdf.jsPDF({ orientation: land ? "landscape" : "portrait", unit: "mm", format, compress: true });
    const fit = Math.min(w / shot.width, h / shot.height);
    pdf.addImage(shot.toDataURL("image/jpeg", 0.86), "JPEG", (w - shot.width * fit) / 2, 0, shot.width * fit, shot.height * fit);
    shot.width = 0; // lepaskan memori kanvas (HP)
    await new Promise((r) => setTimeout(r));
  }
  return new File([pdf!.output("blob")], fileName, { type: "application/pdf" });
}
