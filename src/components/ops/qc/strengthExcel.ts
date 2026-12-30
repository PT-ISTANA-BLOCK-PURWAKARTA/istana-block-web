import type { Worksheet } from "exceljs";
import { strengthTables, strengthTitle, type DocTable, type StrengthDoc } from "@/lib/ops/shared/strengthDoc";
import { addLetterhead, addSheet, addTable, newWorkbook, rowHeight, saveWorkbook } from "@/lib/styledExcel";
import { qnum } from "./labels";

const FONT = { name: "Arial", size: 9.5 };

/** Unduh satu laporan uji kuat tekan sebagai Excel berkop, isinya sama dengan dokumen cetak (padanan exportStrengthTestDocument di app kirim). */
export async function downloadStrengthExcel(test: StrengthDoc, detail: boolean) {
  const { samples, averages, standard } = strengthTables(test, detail);
  const last = samples.columns.length;
  const workbook = await newWorkbook();
  const sheet = addSheet(workbook, "Uji Kuat Tekan", false);
  let row = await addLetterhead(workbook, sheet, last, "Hasil uji kuat tekan beton", `Tanggal laporan : ${test.reportDate.split("-").reverse().join("/")}${test.isRnd ? " · R&D / percobaan" : ""}`);
  const section = (title: string, table: DocTable) => {
    const cell = sheet.getCell(row, 1);
    cell.value = title;
    cell.font = { ...FONT, size: 10.5, bold: true, color: { argb: "FF1F3441" } };
    row = addTable(sheet, row + 1, table.columns, table.rows) + 1;
  };

  row = addTable(sheet, row, samples.columns, samples.rows);
  const note = sheet.getCell(row, 1);
  note.value = "Hasil uji tekan beton berdasarkan sample yang dikirim ke Lab. PT. Istana Block Purwakarta";
  note.font = { ...FONT, size: 9, italic: true };
  row += 2;
  if (averages.rows.length) section("RATA-RATA PER BATCH & FASE UMUR (≥ 2 SAMPEL)", averages);
  const info: [string, string][] = [
    ["Nama Perusahaan", test.companyName], ["Alamat", test.address], ["Mutu Beton", test.concreteGrade], ["Tertuju", test.addressedTo],
    ...(test.composition.length ? [["Catatan", test.composition.map((m) => `${m.name.toUpperCase()} ${qnum(m.qty)} ${m.unit}`).join(", ")] as [string, string]] : []),
    ...(test.notes ? [["Note", test.notes] as [string, string]] : []),
  ];
  const width = Array.from({ length: last - 2 }, (_, i) => sheet.getColumn(i + 3).width ?? 9).reduce((a, b) => a + b, 0);
  for (const [label, value] of info) {
    sheet.mergeCells(row, 1, row, 2);
    sheet.mergeCells(row, 3, row, last);
    Object.assign(sheet.getCell(row, 1), { value: label, font: { ...FONT, bold: true }, alignment: { vertical: "top" } });
    Object.assign(sheet.getCell(row, 3), { value: `: ${value ?? ""}`, font: FONT, alignment: { vertical: "top", wrapText: true } });
    sheet.getRow(row).height = rowHeight([`: ${value ?? ""}`], [width], 9.5);
    row++;
  }
  row++;
  if (standard.rows.length) section(`STANDARISASI (${test.concreteGrade})`, standard);
  signatures(sheet, row, last, [["Diperiksa Lab Pengujian", test.labSignedByName], ["Mengetahui Pimpinan", test.leaderSignedByName]]);
  await saveWorkbook(workbook, `${strengthTitle(test)}.xlsx`);
}

function signatures(sheet: Worksheet, row: number, columns: number, people: [string, string | null][]) {
  const span = Math.floor(columns / people.length);
  people.forEach(([title, name], i) => {
    const col = 1 + i * span;
    for (const [at, text, bold] of [[row, title, true], [row + 4, `( ${name ?? "......................."} )`, false]] as const) {
      sheet.mergeCells(at, col, at, col + span - 1);
      Object.assign(sheet.getCell(at, col), { value: text, font: { ...FONT, bold }, alignment: { horizontal: "center" } });
    }
  });
}
