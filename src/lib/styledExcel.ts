// Excel rapi bergaya formulir perusahaan (sama dengan app lama, client/src/lib/styledExcel.ts): kop surat (logo +
// nama perusahaan + alamat), tabel bergaris tebal, header abu-abu tebal, footer cetak. Hanya untuk komponen "use client".
// ExcelJS dimuat saat tombol ditekan dari aset statis /vendor (seperti SheetJS di lib/ops/excel.ts), jadi tidak ikut
// bundel awal maupun bundel server Worker. Paket npm `exceljs` (devDependency) hanya dipakai untuk tipe.
import type { Workbook, Worksheet } from "exceljs";

/** Salinan node_modules/exceljs/dist/exceljs.min.js; ganti berkas & versinya bersamaan bila exceljs dinaikkan. */
const EXCELJS_URL = "/vendor/exceljs-4.4.0.min.js";

export type Brand = { name: string; products?: string; address: string; phone: string; logo: string };

export const IB_BRAND: Brand = {
  name: "PT. ISTANA BLOCK PURWAKARTA",
  products: "Paving Block, Grass Block, Genteng Beton, Batako, U-Ditch, Buis Beton, Kanstin, Dll.",
  address: "Jl. Terusan Kapten Halim No. 121, Sawah Kulon, Kec. Pasawahan, Kab. Purwakarta, Jawa Barat 41172",
  phone: "(0264) 200476 · 0812 8177 7660 · 0878 8177 7660",
  logo: "/brand/logo-ib-mark.png",
};
const IBN_BRAND: Brand = { ...IB_BRAND, name: "CV. ISTANA BANGUN NUSANTARA", products: undefined, logo: "/brand/logo-ibn.png" };
/** Kop sesuai nama perusahaan di laporan; selain IBN memakai kop PT. Istana Block Purwakarta. */
export const brandOf = (company?: string): Brand => (/istana bangun nusantara/i.test(company ?? "") ? IBN_BRAND : IB_BRAND);
export const FOOTER_TEXT = "PT. Istana Block Purwakarta";

export type Cell = string | number | Date | null | undefined | { value: string | number | Date | null; numFmt?: string; bold?: boolean; color?: string };
export type Column = { header: string; width?: number; numFmt?: string; align?: "left" | "center" | "right" };

/** Format angka rupiah tanpa desimal; negatif dalam kurung. */
export const RP = '#,##0;(#,##0);"-"';

const THIN = { style: "thin" as const, color: { argb: "FF000000" } };
const MEDIUM = { style: "medium" as const, color: { argb: "FF000000" } };
const HEADER_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFE4E7EB" } };

type ExcelJSGlobal = { Workbook: new () => Workbook };
let excelJs: Promise<ExcelJSGlobal> | null = null;
function loadExcelJS(): Promise<ExcelJSGlobal> {
  excelJs ??= new Promise<ExcelJSGlobal>((resolve, reject) => {
    const w = window as unknown as { ExcelJS?: ExcelJSGlobal };
    if (w.ExcelJS) return resolve(w.ExcelJS);
    const s = Object.assign(document.createElement("script"), { src: EXCELJS_URL, async: true });
    s.onload = () => (w.ExcelJS ? resolve(w.ExcelJS) : reject(new Error("ExcelJS tidak termuat")));
    s.onerror = () => { excelJs = null; reject(new Error("Gagal memuat pustaka Excel. Coba lagi.")); };
    document.head.appendChild(s);
  });
  return excelJs;
}

const logos = new Map<string, Promise<string | null>>();
/** Logo kop sebagai PNG base64 (gambar webp/png digambar ulang ke kanvas). */
function logoPng(src: string) {
  if (!logos.has(src)) {
    logos.set(src, (async () => {
      try {
        const blob = await fetch(src).then((r) => r.blob());
        const bitmap = await createImageBitmap(blob);
        const canvas = Object.assign(document.createElement("canvas"), { width: 240, height: 240 });
        const ctx = canvas.getContext("2d")!;
        const scale = Math.min(240 / bitmap.width, 240 / bitmap.height);
        ctx.drawImage(bitmap, (240 - bitmap.width * scale) / 2, (240 - bitmap.height * scale) / 2, bitmap.width * scale, bitmap.height * scale);
        return canvas.toDataURL("image/png");
      } catch {
        return null;
      }
    })());
  }
  return logos.get(src)!;
}

/** Logo disimpan sekali saja per berkas walau dipakai di banyak sheet. */
const logoIds = new WeakMap<Workbook, Map<string, number>>();
async function logoId(workbook: Workbook, src: string): Promise<number | null> {
  const base64 = await logoPng(src);
  if (!base64) return null;
  const ids = logoIds.get(workbook) ?? new Map<string, number>();
  logoIds.set(workbook, ids);
  if (!ids.has(src)) ids.set(src, workbook.addImage({ base64, extension: "png" }));
  return ids.get(src)!;
}

/** Perkiraan jumlah baris teks di kolom selebar `width` karakter (pindah baris per kata, seperti Excel). */
export function wrappedLines(text: string, width: number) {
  const room = Math.max(width - 1.5, 3);
  return text.split("\n").reduce((lines, part) => {
    let used = 0, count = 1;
    for (const word of part.split(" ")) {
      if (used && used + 1 + word.length > room) { count++; used = 0; }
      used += (used ? 1 : 0) + word.length;
      while (used > room) { count++; used -= room; }
    }
    return lines + count;
  }, 0);
}
/** Tinggi baris (pt) supaya teks yang melipat tidak terpotong saat dibuka / dicetak dari Excel. Batas Excel 409. */
export const rowHeight = (texts: string[], widths: number[], size = 10) => Math.min(409, 4 + size * 1.28 * Math.max(1, ...texts.map((text, i) => wrappedLines(text, (widths[i] * 10) / size))));

export async function newWorkbook(company = FOOTER_TEXT) {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = company;
  workbook.company = company;
  workbook.created = new Date();
  return workbook;
}

/** Sheet baru dengan pengaturan cetak (A4, muat selebar halaman) dan footer perusahaan. */
export function addSheet(workbook: Workbook, name: string, landscape = true, footer = FOOTER_TEXT) {
  const safe = name.replace(/[\\/?*[\]:]/g, "-").slice(0, 31);
  let unique = safe, index = 2;
  while (workbook.getWorksheet(unique)) unique = `${safe.slice(0, 28)} ${index++}`;
  return workbook.addWorksheet(unique, {
    pageSetup: { paperSize: 9, orientation: landscape ? "landscape" : "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.2, footer: 0.25 } },
    headerFooter: { oddFooter: `&L&8${footer}&C&8Halaman &P dari &N&R&8Dicetak &D` },
    views: [{ showGridLines: false }],
  });
}

/**
 * Kop surat di baris 1–4 + garis ganda di bawahnya, lalu judul & keterangan. Mengembalikan baris kosong berikutnya.
 * `columns` = jumlah kolom tabel (untuk lebar kop).
 */
export async function addLetterhead(workbook: Workbook, sheet: Worksheet, columns: number, title: string, subtitle?: string, brand: Brand = IB_BRAND) {
  const last = Math.max(columns, 6);
  const imageId = await logoId(workbook, brand.logo);
  if (imageId !== null) {
    sheet.addImage(imageId, { tl: { col: 0.15, row: 0.15 }, ext: { width: 64, height: 64 } });
  }
  const lines: [string, number, boolean][] = [[brand.name, 15, true], ...(brand.products ? [[brand.products, 9, false] as [string, number, boolean]] : []), [brand.address, 9, false], [`Telp. ${brand.phone}`, 9, false]];
  lines.forEach(([text, size, bold], index) => {
    const row = index + 1;
    sheet.mergeCells(row, 2, row, last);
    const cell = sheet.getCell(row, 2);
    cell.value = text;
    cell.font = { name: "Arial", size, bold, color: { argb: index === 0 ? "FF1F3441" : "FF333333" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(row).height = index === 0 ? 22 : index === lines.length - 1 ? 18 : 13;
  });
  const lineRow = Math.max(lines.length, 4);
  for (let col = 1; col <= last; col++) sheet.getCell(lineRow, col).border = { bottom: { style: "double", color: { argb: "FF000000" } } };
  const titleRow = lineRow + 2;
  sheet.mergeCells(titleRow, 1, titleRow, last);
  const titleCell = sheet.getCell(titleRow, 1);
  titleCell.value = title.toUpperCase();
  titleCell.font = { name: "Arial", size: 13, bold: true };
  titleCell.alignment = { horizontal: "center" };
  if (subtitle) {
    sheet.mergeCells(titleRow + 1, 1, titleRow + 1, last);
    const sub = sheet.getCell(titleRow + 1, 1);
    sub.value = subtitle;
    sub.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF444444" } };
    sub.alignment = { horizontal: "center" };
  }
  return titleRow + (subtitle ? 3 : 2);
}

/** Kop surat dalam SATU baris tinggi (baris 1), untuk berkas yang nomor barisnya tidak boleh bergeser (form F-IB, paket audit). */
export async function addKopRow(workbook: Workbook, sheet: Worksheet, last: number, widths: number[], brand: Brand = IB_BRAND) {
  const lines = [brand.products, brand.address, `Telp. ${brand.phone}`].filter((x): x is string => Boolean(x));
  const room = Math.max(widths.slice(0, last).reduce((a, b) => a + b, 0) * 1.05 - 22, 20);
  sheet.unMergeCells(1, 1, 1, last);
  sheet.mergeCells(1, 1, 1, last);
  const cell = sheet.getCell(1, 1);
  cell.value = { richText: [
    { text: `${brand.name}\n`, font: { name: "Arial", size: 16, bold: true, color: { argb: "FF1F3441" } } },
    { text: lines.join("\n"), font: { name: "Arial", size: 9, color: { argb: "FF333333" } } },
  ] };
  cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  for (let col = 1; col <= last; col++) sheet.getCell(1, col).border = { bottom: { style: "double", color: { argb: "FF000000" } } };
  sheet.getRow(1).height = Math.max(68, 30 + 12.5 * lines.reduce((n, text) => n + Math.ceil(text.length / room), 0));
  const imageId = await logoId(workbook, brand.logo);
  if (imageId !== null) sheet.addImage(imageId, { tl: { col: 0.15, row: 0.08 }, ext: { width: 70, height: 70 } });
}

/** Paket audit (dirangkai SheetJS: baris 1 perusahaan, 2 judul, 3 periode, 4 waktu cetak, 6 judul kolom) → berkop & bergaris. */
export async function styleAuditWorkbook(workbook: Workbook) {
  for (const sheet of workbook.worksheets) {
    const last = Math.max(sheet.columnCount, 1), widths = Array.from({ length: last }, (_, i) => sheet.getColumn(i + 1).width ?? 9);
    sheet.eachRow((row, r) => row.eachCell((cell) => {
      if (r === 2) Object.assign(cell, { font: { name: "Arial", size: 13, bold: true }, alignment: { horizontal: "center" } });
      else if (r < 6) Object.assign(cell, { font: { name: "Arial", size: 9.5 }, alignment: { horizontal: "center" } });
      else if (r === 6) Object.assign(cell, { font: { name: "Arial", size: 9.5, bold: true }, fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFE7EAEE" } }, alignment: { horizontal: "center", vertical: "middle", wrapText: true }, border: { top: MEDIUM, bottom: MEDIUM, left: THIN, right: THIN } });
      else Object.assign(cell, { font: { name: "Arial", size: 9 }, alignment: { vertical: "top", wrapText: typeof cell.value === "string" }, border: { top: THIN, bottom: THIN, left: THIN, right: THIN } });
    }));
    sheet.eachRow((row, r) => { if (r > 5) row.height = rowHeight(widths.map((_, i) => { const v = row.getCell(i + 1).value; return typeof v === "string" ? v : ""; }), widths, r === 6 ? 9.5 : 9) + (r === 6 ? 4 : 0); });
    await addKopRow(workbook, sheet, last, widths);
    sheet.pageSetup = { ...sheet.pageSetup, paperSize: 9, orientation: widths.reduce((a, b) => a + b, 0) > 105 ? "landscape" : "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "6:6" };
    sheet.headerFooter = { ...sheet.headerFooter, oddFooter: `&L&8${FOOTER_TEXT}&C&8Halaman &P dari &N&R&8Dicetak &D` };
  }
}

const isDateValue = (value: unknown): value is Date => value instanceof Date && !Number.isNaN(value.getTime());

export function cellText(value: Cell): string {
  if (value === null || value === undefined) return "";
  if (isDateValue(value)) return "dd/mm/yyyy";
  if (typeof value === "object") return value.value === null ? "" : isDateValue(value.value) ? "dd/mm/yyyy" : String(value.value);
  return String(value);
}

/**
 * Tabel bergaris: header tebal abu-abu, garis luar & bawah header tebal (medium), garis dalam hitam tipis.
 * Mengembalikan baris setelah tabel.
 */
export function addTable(sheet: Worksheet, startRow: number, columns: Column[], rows: Cell[][], options: { dateFormat?: string; autoFilter?: boolean } = {}) {
  const header = sheet.getRow(startRow);
  columns.forEach((column, index) => {
    const cell = header.getCell(1 + index);
    cell.value = column.header;
    cell.font = { name: "Arial", size: 9.5, bold: true };
    cell.fill = HEADER_FILL;
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = { top: MEDIUM, bottom: MEDIUM, left: index === 0 ? MEDIUM : THIN, right: index === columns.length - 1 ? MEDIUM : THIN };
    const current = sheet.getColumn(1 + index);
    const width = column.width ?? Math.min(Math.max(column.header.length + 3, ...rows.map((row) => cellText(row[index]).length + 2), 8), 48);
    if (!current.width || current.width < width) current.width = width;
  });
  const widths = columns.map((_, index) => sheet.getColumn(1 + index).width ?? 9);
  header.height = Math.max(20, rowHeight(columns.map((column) => column.header), widths, 9.5) + 4);
  rows.forEach((values, rowIndex) => {
    const row = sheet.getRow(startRow + 1 + rowIndex);
    const lastRow = rowIndex === rows.length - 1;
    columns.forEach((column, index) => {
      const cell = row.getCell(1 + index);
      const raw = values[index];
      const spec = raw !== null && typeof raw === "object" && !isDateValue(raw) ? raw : null;
      const value = (spec ? spec.value : raw) as string | number | Date | null | undefined;
      cell.value = value === undefined ? null : value;
      const numFmt = spec?.numFmt ?? (isDateValue(value) ? options.dateFormat ?? "dd/mm/yyyy" : column.numFmt);
      if (numFmt) cell.numFmt = numFmt;
      cell.font = { name: "Arial", size: 9.5, bold: spec?.bold, color: spec?.color ? { argb: spec.color } : undefined };
      cell.alignment = { vertical: "top", wrapText: typeof value === "string" && value.length > widths[index] - 1.5, horizontal: column.align ?? (typeof value === "number" || isDateValue(value) ? "right" : "left") };
      cell.border = { top: THIN, bottom: lastRow ? MEDIUM : THIN, left: index === 0 ? MEDIUM : THIN, right: index === columns.length - 1 ? MEDIUM : THIN };
    });
    // Baris judul kelompok (satu sel saja) digabung / meluber ke samping, tidak perlu ditinggikan.
    if (values.filter((value) => cellText(value)).length > 1) row.height = rowHeight(columns.map((_, index) => cellText(values[index])), widths, 9.5);
  });
  if (!rows.length) {
    sheet.mergeCells(startRow + 1, 1, startRow + 1, columns.length);
    const cell = sheet.getCell(startRow + 1, 1);
    cell.value = "Tidak ada data pada periode ini";
    cell.font = { name: "Arial", size: 9.5, italic: true, color: { argb: "FF777777" } };
    cell.alignment = { horizontal: "center" };
    cell.border = { top: THIN, bottom: MEDIUM, left: MEDIUM, right: MEDIUM };
  }
  if (options.autoFilter && rows.length) sheet.autoFilter = { from: { row: startRow, column: 1 }, to: { row: startRow + rows.length, column: columns.length } };
  return startRow + Math.max(rows.length, 1) + 1;
}

/** Baris ringkasan "Label : nilai" tebal di bawah tabel (mis. Saldo Awal / Saldo Akhir / Mutasi). */
export function addSummary(sheet: Worksheet, row: number, labelCol: number, valueCol: number, items: [string, number][]) {
  items.forEach(([label, value], i) => {
    const l = sheet.getCell(row + i, labelCol);
    l.value = label;
    l.font = { name: "Arial", size: 9.5, bold: true };
    const v = sheet.getCell(row + i, valueCol);
    v.value = value;
    v.numFmt = RP;
    v.font = { name: "Arial", size: 9.5, bold: true, color: value < 0 ? { argb: "FFC62828" } : undefined };
    v.alignment = { horizontal: "right" };
  });
  return row + items.length + 1;
}

/** Tujuan berkas jadi: langsung diunduh (saveWorkbook) atau dibuka di pratinjau (DocButtons). */
export type Deliver = (workbook: Workbook, filename: string) => void | Promise<void>;

/** Simpan sebagai berkas .xlsx (unduhan di browser). */
export const saveWorkbook: Deliver = async (workbook, filename) => {
  const buffer = await workbook.xlsx.writeBuffer();
  saveBlob(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename);
};

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), { href: url, download: filename.replace(/[\\/:*?"<>|]/g, "-") });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Tanggal "YYYY-MM-DD" sebagai tanggal Excel tanpa geser zona waktu. */
export const excelDay = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))));
