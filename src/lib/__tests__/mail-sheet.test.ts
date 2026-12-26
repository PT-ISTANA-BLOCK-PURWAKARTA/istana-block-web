import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { isCsv, isDocx, isSheet } from "../mail/files";
import { MAX_ROWS, readSheets } from "../mail/sheet";

const bytes = (wb: XLSX.WorkBook) => XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

describe("pratinjau Excel lampiran email", () => {
  it("membaca lembar, format angka, sel gabungan, dan menyembunyikan lembar tersembunyi", async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([["REKAP", null], ["Paving", 1500000]]);
    ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }];
    ws.B2.z = "#,##0";
    XLSX.utils.book_append_sheet(wb, ws, "Order");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["x"]]), "Rahasia");
    wb.Workbook = { Sheets: [{ Hidden: 0 }, { Hidden: 1 }] };
    const s = await readSheets(XLSX, bytes(wb), false);
    expect(s.map((x) => x.name)).toEqual(["Order"]);
    expect(s[0].rows[0]).toEqual([{ text: "REKAP", num: false, rowSpan: 1, colSpan: 2 }, null]);
    expect(s[0].rows[1][1]).toEqual({ text: "1,500,000", num: true });
    expect(s[0].cut).toBe(false);
  });

  it("memotong lembar panjang dan memberi tahu", async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(Array.from({ length: MAX_ROWS + 50 }, (_, i) => [i])), "A");
    const [s] = await readSheets(XLSX, bytes(wb), false);
    expect(s.rows).toHaveLength(MAX_ROWS);
    expect(s.cut).toBe(true);
  });

  it("CSV: nomor HP tetap utuh", async () => {
    const [s] = await readSheets(XLSX, new TextEncoder().encode("Nama,HP\nBudi é,08123456789\n").buffer as ArrayBuffer, true);
    expect(s.rows[1].map((c) => c?.text)).toEqual(["Budi é", "08123456789"]);
  });

  it("rumus tanpa hasil tersimpan ditampilkan sebagai rumus", async () => {
    const wb = XLSX.utils.book_new();
    const ws: XLSX.WorkSheet = { "!ref": "A1:B1", A1: { t: "n", v: 2 }, B1: { t: "z", f: "SUM(A1:A1)" } };
    XLSX.utils.book_append_sheet(wb, ws, "A");
    const [s] = await readSheets(XLSX, bytes(wb), false);
    expect(s.rows[0][1]?.text).toBe("=SUM(A1:A1)");
    expect(s.formulaOnly).toBe(true);
  });

  it("mengenali jenis berkas", () => {
    expect(isSheet("contoh.xlsx", "application/octet-stream")).toBe(true);
    expect(isSheet("contoh", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")).toBe(true);
    expect(isSheet("surat.pdf", "application/pdf")).toBe(false);
    expect(isCsv("data.csv", "application/vnd.ms-excel")).toBe(true);
    expect(isDocx("CV", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBe(true);
    expect(isDocx("CV.docx", "application/octet-stream")).toBe(true);
    expect(isDocx("CV.doc", "application/msword")).toBe(false);
  });
});
