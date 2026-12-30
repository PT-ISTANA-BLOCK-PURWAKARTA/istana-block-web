// Excel form ISO: tampilan sama dengan file form F-IB (warna, garis, kolom abu-abu) ditambah kop surat perusahaan.
// Baris 1 kop, 2 judul & kode, 3 peringatan, 4 judul kolom, 5 keterangan periode, data mulai baris 6. Nomor baris itu JANGAN digeser:
// file "Rekap Form Audit SNI" membaca B6:B505 dst. tiap sheet F-IB, dan berkas ini langsung mengganti file di folder audit.
// Khusus klien: ExcelJS dimuat dinamis saat tombol ditekan (tidak membebani Worker).
import type { Cell as SheetCell, Workbook, Worksheet } from "exceljs";
import { ENVIRONMENT_LIMITS, FORM_BY_CODE, ISO_CODES, SNI_PAVING, type IsoCode, type IsoColumn, type IsoForm, type IsoValues } from "@/lib/ops/shared/isoForms";
import { OBJECTIVE_GROUPS } from "@/lib/ops/shared/isoObjectives";
import { dashboardItems, objectiveRows, objectiveSummary, RECAP_LINES, rangeText, type DayRange, type IsoOverview } from "@/lib/ops/shared/isoRecap";
import { addKopRow, addLetterhead, addSheet, addTable, excelDay, newWorkbook, rowHeight, saveWorkbook, type Cell, type Column, type Deliver } from "@/lib/styledExcel";

export type ExportRow = { number: string | null; values: IsoValues };
export type ExportMeta = DayRange & { printedBy: string; printedAt: Date };

const NOTICE = "DOKUMEN INTERNAL - penggandaan & distribusi form ini harus seizin manajemen PT. Istana Block Purwakarta; form cetak tanpa No. Seri Cetak dianggap TIDAK TERKENDALI.";
/** Revisi & tanggal terbit seperti tertulis di file form asli (default Rev. 00, 15/10/2026). */
const REVISION: Partial<Record<IsoCode, [string, string]>> = {
  "F-IB-07": ["01", "29/10/2026"], "F-IB-08": ["01", "29/10/2026"], "F-IB-10": ["01", "29/10/2026"], "F-IB-17": ["00", "29/10/2026"], "F-IB-18": ["00", "15/11/2026"],
};
export const revisionOf = (code: IsoCode) => REVISION[code] ?? ["00", "15/10/2026"];
const NUMBER_FORMATS = { percent: "0.0%", decimal1: "0.0", decimal2: "0.00", integer: "0" } as const;

const NAVY = "FF1F4E79", GREY = "FFF2F2F2";
const LINE = { style: "thin" as const, color: { argb: "FFBFBFBF" } };
const BOX = { top: LINE, bottom: LINE, left: LINE, right: LINE };
const solid = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });
/** Warna status, sama dengan pewarnaan otomatis di file form. */
const GOOD = ["LULUS", "Sesuai", "Tercapai", "Closed", "Terjadwal", "Baik - Disetujui (AVL)", "Tepat waktu", "Selesai", "Diterima", "Ada", "Siap", "Baik", "Normal", "Layak"];
const WARN = ["SEGERA", "Cukup - Perlu Pembinaan", "Sebagian", "Proses", "Berjalan", "Perlu Perbaikan", "Diterima Bersyarat", "Pending", "Kurang", "Selesai terlambat", "Diperbaiki", "Sedang"];
const BAD = ["TIDAK LULUS", "Tidak Sesuai", "Tidak Tercapai", "Open", "TERLAMBAT", "Kurang - Evaluasi Ulang", "Ditolak/Retur", "Belum Ada", "Belum", "Tidak", "Rusak/Berhenti", "Asam", "Basa", "Di bawah standar", "Di atas standar", "Dimusnahkan", "Berat"];
export const statusFill = (value: unknown) => (typeof value !== "string" ? null : GOOD.includes(value) ? "FFC6EFCE" : WARN.includes(value) ? "FFFFEB9C" : BAD.includes(value) ? "FFFFC7CE" : null);

const printed = (meta: ExportMeta) => meta.printedAt.toLocaleString("id-ID", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

function setValue(cell: SheetCell, column: IsoColumn, value: unknown) {
  if (value === null || value === undefined || value === "") return;
  if (column.type === "date" && typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    cell.value = excelDay(value);
    cell.numFmt = "dd/mm/yyyy";
  } else if (typeof value === "number") {
    cell.value = value;
    if (column.format) cell.numFmt = NUMBER_FORMATS[column.format];
  } else cell.value = String(value);
}

/** Kolom form: kolom resmi dulu, kolom tambahan aplikasi di paling kanan. */
const exportColumns = (form: IsoForm) => [...form.columns.filter((column) => !column.extra), ...form.columns.filter((column) => column.extra)];

export async function formSheet(workbook: Workbook, form: IsoForm, rows: ExportRow[], meta: ExportMeta): Promise<Worksheet> {
  const columns = exportColumns(form), last = columns.length + 1;
  const [rev, issued] = revisionOf(form.code);
  const sheet = addSheet(workbook, form.code);
  sheet.headerFooter.oddFooter = `&L&7DOKUMEN INTERNAL PT. Istana Block Purwakarta&C&8Dibuat (QC): ____________    Diperiksa (Manager): ____________    Disetujui (Pimpinan): ____________&R&7${form.code} Rev.${rev} | Terbit ${issued} | Hal &P/&N`;
  const widths = [form.code === "F-IB-15" ? 14 : 7, ...columns.map((column) => column.width ?? Math.min(Math.max(column.label.length + 2, 11), 20))];
  widths.forEach((width, i) => { sheet.getColumn(i + 1).width = width; });
  const total = widths.reduce((a, b) => a + b, 0);
  const wrapped = (text: string, chars: number) => Math.ceil(text.length / Math.max(chars, 20));

  await addKopRow(workbook, sheet, last, widths); // baris 1

  // Baris 2: judul + kode dokumen, kanan: No. Seri Cetak.
  const code = `Kode: ${form.code}  |  Rev. ${rev}  |  Tgl Terbit: ${issued}  |  Klausul ISO 9001:2015: ${form.clause}  |  Prosedur: ${form.procedure}  |  Menggantikan: ${form.replaces}`;
  const left = widths.slice(0, last - 3).reduce((a, b) => a + b, 0);
  sheet.mergeCells(2, 1, 2, last - 3);
  const title = sheet.getCell(2, 1);
  title.value = { richText: [{ text: `${form.title}\n`, font: { name: "Arial", size: 14, bold: true, color: { argb: NAVY } } }, { text: code, font: { name: "Arial", size: 9, color: { argb: "FF595959" } } }] };
  title.alignment = { vertical: "middle", wrapText: true };
  sheet.getRow(2).height = 8 + 19 * wrapped(form.title, left * 0.7) + 12.5 * wrapped(code, left * 1.05);
  const serial = sheet.getCell(2, last - 2);
  serial.value = "No. Seri Cetak:";
  serial.font = { name: "Arial", size: 9, bold: true };
  serial.alignment = { horizontal: "right", vertical: "middle", wrapText: true };
  sheet.mergeCells(2, last - 1, 2, last);
  sheet.getCell(2, last - 1).border = BOX;

  sheet.mergeCells(3, 1, 3, last);
  const notice = sheet.getCell(3, 1);
  notice.value = NOTICE;
  notice.font = { name: "Arial", size: 9, bold: true, color: { argb: "FFC00000" } };
  notice.alignment = { vertical: "middle", wrapText: true };
  sheet.getRow(3).height = 3 + 12.5 * wrapped(NOTICE, total * 0.95);

  [form.numberLabel, ...columns.map((column) => column.label)].forEach((label, i) => {
    const cell = sheet.getCell(4, i + 1);
    cell.value = label;
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = solid(NAVY);
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = BOX;
  });
  sheet.getRow(4).height = 42;

  sheet.mergeCells(5, 2, 5, last);
  sheet.getCell(5, 1).value = "Periode";
  sheet.getCell(5, 2).value = `${rangeText(meta)} · dicetak dari aplikasi Istana Block ${printed(meta)} oleh ${meta.printedBy} · ${rows.length} rekaman${form.master ? " (daftar induk: semua alat)" : ""}`;
  for (const at of [1, 2]) Object.assign(sheet.getCell(5, at), { font: { name: "Arial", size: 10, italic: true, color: { argb: "FF767676" } }, fill: solid("FFE7E6E6"), alignment: { vertical: "middle" }, border: BOX });

  rows.forEach((row, index) => {
    const at = sheet.getRow(6 + index);
    const number = at.getCell(1);
    number.value = row.number ?? index + 1;
    Object.assign(number, { font: { name: "Arial", size: 10 }, fill: solid(GREY), alignment: { horizontal: "center", vertical: "top", wrapText: true }, border: BOX });
    columns.forEach((column, i) => {
      const cell = at.getCell(i + 2), value = row.values[column.key];
      setValue(cell, column, value);
      cell.font = { name: "Arial", size: 10 };
      cell.alignment = { vertical: "top", wrapText: typeof cell.value === "string" };
      cell.border = BOX;
      const fill = (column.type === "select" || column.auto ? statusFill(value) : null) ?? (column.auto ? GREY : null);
      if (fill) cell.fill = solid(fill);
    });
    at.height = rowHeight([String(number.value), ...columns.map((column) => (typeof row.values[column.key] === "string" && column.type !== "date" ? String(row.values[column.key]) : ""))], widths);
  });
  if (rows.length) sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 5 + rows.length, column: last } };
  sheet.pageSetup.printTitlesRow = "4:4";
  return sheet;
}

async function standardSheet(workbook: Workbook) {
  const sheet = addSheet(workbook, "Standar");
  let row = await addLetterhead(workbook, sheet, 5, "Standar acuan untuk perhitungan otomatis", "SNI 03-0691-1996 Bata Beton (Paving Block) — syarat fisik per mutu");
  row = addTable(sheet, row, [{ header: "Mutu", width: 16 }, { header: "Kuat Tekan Rata-rata Min (MPa)", width: 31 }, { header: "Kuat Tekan Individu Min (MPa)", width: 30 }, { header: "Penyerapan Air Rata-rata Maks (%)", width: 34 }, { header: "Contoh Penggunaan", width: 30 }],
    Object.entries(SNI_PAVING).map(([grade, value]) => [grade, value.strength, value.strengthMin, value.absorption, value.use]));
  const note = (at: number, text: string, bold = false) => {
    sheet.mergeCells(at, 1, at, 5);
    Object.assign(sheet.getCell(at, 1), { value: text, font: { name: "Arial", size: bold ? 10 : 9, bold, italic: !bold } });
  };
  note(row, "Uji kuat tekan internal dari aplikasi memakai mutu K (kg/cm²) dan batas sesuai umur benda uji (tabel standar form uji tekan).");
  note(row + 2, "Standar lingkungan kerja", true);
  addTable(sheet, row + 3, [{ header: "Parameter" }, { header: "Batas Min" }, { header: "Batas Maks" }, { header: "Satuan" }], Object.entries(ENVIRONMENT_LIMITS).map(([name, value]) => [name, value.min, value.max, value.unit]));
}

const formatted = (value: number | null, format?: string): Cell => (value === null ? null : format ? { value, numFmt: NUMBER_FORMATS[format as keyof typeof NUMBER_FORMATS] } : value);

async function summarySheet(workbook: Workbook, overview: IsoOverview, monthly: { label: string; overview: IsoOverview }[], meta: ExportMeta) {
  const months = monthly.length > 1 ? monthly : [];
  const sheet = addSheet(workbook, "Ringkasan");
  const columns: Column[] = [{ header: "Uraian", width: 42 }, { header: "Sumber", width: 44 }, ...months.map((month) => ({ header: month.label, width: 11 })), { header: "Total periode", width: 16 }];
  let row = await addLetterhead(workbook, sheet, columns.length, "Rekap Form Mutu ISO 9001:2015 & SNI", `Periode ${rangeText(meta)} · dicetak dari aplikasi ${printed(meta)} oleh ${meta.printedBy}`);
  row = addTable(sheet, row, [{ header: "Dashboard", width: 42 }, { header: "Keterangan", width: 44 }, { header: "Nilai", width: 11 }], dashboardItems(overview).map((item) => [item.label, item.hint ?? "", item.format === "percent" && item.value === null ? "-" : formatted(item.value, item.format)]));
  const body: Cell[][] = [];
  for (const line of RECAP_LINES) {
    if (line.section) body.push([{ value: line.section, bold: true }]);
    body.push([line.label, line.code ? FORM_BY_CODE[line.code as IsoCode].fileName : line.source ?? "", ...months.map((month) => formatted(line.value(month.overview), line.format)), formatted(line.value(overview), line.format)]);
  }
  addTable(sheet, row + 1, columns, body);
}

async function objectivesSheet(workbook: Workbook, overview: IsoOverview, meta: ExportMeta) {
  const rows = objectiveRows(overview), summary = objectiveSummary(rows);
  const sheet = addSheet(workbook, "Sasaran Mutu (F-IB-16)");
  const columns: Column[] = [{ header: "No", width: 5, align: "center" }, { header: "Sasaran Mutu", width: 48 }, { header: "Target", width: 9 }, { header: "Dasar Perhitungan", width: 40 }, { header: "Periode", width: 14 }, { header: "Penanggung Jawab", width: 22 }, { header: "Jumlah Total", width: 11 }, { header: "Jumlah Tercapai", width: 12 }, { header: "% Tercapai", width: 11 }, { header: "Status", width: 18 }, { header: "Sumber Data", width: 44 }];
  const start = await addLetterhead(workbook, sheet, columns.length, "Form Sasaran Mutu", `F-IB-16 · Rev. 00 · Terbit 23 Desember 2026 · Periode ${rangeText(meta)}`);
  const body: Cell[][] = [], groups: number[] = [];
  for (const group of OBJECTIVE_GROUPS) {
    groups.push(body.length);
    body.push([{ value: group.title, bold: true }]);
    for (const row of rows.filter((item) => item.group === group.id)) {
      body.push([
        row.no, row.text, { value: row.target, numFmt: row.target === 1 ? "0%" : "0.0%" }, row.basis, row.period, row.pic, row.total, row.achieved,
        row.percent === null ? null : { value: row.percent, numFmt: "0.0%" }, row.status,
        row.source === "auto" ? `Otomatis: ${row.dataSource ?? "data aplikasi"}` : row.source === "manual" ? `Isian manual (${row.months.join(", ")})` : "Belum diisi",
      ]);
    }
  }
  const end = addTable(sheet, start, columns, body);
  sheet.pageSetup.printTitlesRow = `${start}:${start}`;
  for (const index of groups) {
    const at = start + 1 + index;
    sheet.mergeCells(at, 1, at, columns.length);
    Object.assign(sheet.getCell(at, 1), { alignment: { horizontal: "left", vertical: "middle" }, fill: solid("FFDCE6F1") });
  }
  const note = (row: number, text: string) => {
    sheet.mergeCells(row, 1, row, columns.length);
    Object.assign(sheet.getCell(row, 1), { value: text, font: { name: "Arial", size: 9.5, bold: true }, alignment: { horizontal: "left" } });
  };
  note(end + 1, `Ringkasan periode: ${summary.reached} dari ${rows.length} sasaran TERCAPAI | belum tercapai: ${summary.missed} | belum diisi: ${summary.empty}`);
  const signs = [[2, "Dibuat oleh", "Quality Control"], [4, "Diperiksa oleh", "Manajer Perusahaan"], [10, "Disetujui oleh", "Pimpinan"]] as const;
  for (const [col, label, who] of signs) {
    [label, who, "", "", "Nama :", "Tanggal :"].forEach((text, i) => Object.assign(sheet.getCell(end + 3 + i, col), { value: text || null, font: { name: "Arial", size: 9.5, bold: i < 2 } }));
  }
}

/** Satu file form, nama file & sheet sama dengan file aslinya. */
export async function downloadFormFile(form: IsoForm, rows: ExportRow[], meta: ExportMeta, deliver: Deliver = saveWorkbook) {
  const workbook = await newWorkbook();
  await formSheet(workbook, form, rows, meta);
  if (form.code === "F-IB-04" || form.code === "F-IB-05") await standardSheet(workbook);
  await deliver(workbook, form.fileName);
}

/** Semua form dalam satu file: Ringkasan, Sasaran Mutu, tiap form F-IB, Standar. */
export async function downloadAllForms(input: { overview: IsoOverview; monthly: { label: string; overview: IsoOverview }[]; forms: { code: IsoCode; rows: ExportRow[] }[]; meta: ExportMeta }, deliver: Deliver = saveWorkbook) {
  const workbook = await newWorkbook();
  await summarySheet(workbook, input.overview, input.monthly, input.meta);
  await objectivesSheet(workbook, input.overview, input.meta);
  for (const code of ISO_CODES) {
    const item = input.forms.find((form) => form.code === code);
    if (item) await formSheet(workbook, FORM_BY_CODE[code], item.rows, input.meta);
  }
  await standardSheet(workbook);
  await deliver(workbook, `Rekap Form ISO ${input.meta.from} sd ${input.meta.to}.xlsx`);
}
