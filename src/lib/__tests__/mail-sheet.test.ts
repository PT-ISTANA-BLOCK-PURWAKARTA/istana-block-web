import { describe, expect, it } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import * as XLSX from "xlsx";
import { isCsv, isDocx, isSheet } from "../mail/files";
import { evaluate } from "../mail/formula";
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

  // Rumus tanpa nilai tersimpan, seperti berkas buatan program.
  const withoutResults = (sheets: Record<string, XLSX.WorkSheet>) => {
    const wb = XLSX.utils.book_new();
    for (const [n, ws] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, ws, n);
    const z = unzipSync(new Uint8Array(bytes(wb)));
    for (const k of Object.keys(z)) if (k.startsWith("xl/worksheets/sheet")) z[k] = strToU8(strFromU8(z[k]).replace(/<\/f><v>0<\/v>/g, "</f><v></v>"));
    return zipSync(z).buffer as ArrayBuffer;
  };
  const f = (formula: string, z?: string): XLSX.CellObject => ({ t: "n", v: 0, f: formula, ...(z ? { z } : {}) });

  it("menghitung rumus tanpa hasil (contoh rekap kas harian)", async () => {
    const ws = XLSX.utils.aoa_to_sheet([[1250000, 3400000, 275000], [980000, 2610000, 190000], [1575000, 4200000, 310000]]);
    for (let r = 1; r <= 3; r++) { ws[`D${r}`] = f(`A${r}+B${r}`, "#,##0"); ws[`E${r}`] = f(`A${r}-C${r}`, "#,##0"); }
    ws.D4 = f("SUM(D1:D3)", "#,##0");
    ws.E4 = f("SUM(E1:E3)", "#,##0");
    ws["!ref"] = "A1:E4";
    const [s] = await readSheets(XLSX, withoutResults({ Kas: ws }), false);
    expect(s.rows.map((r) => [r[3]?.text, r[4]?.text])).toEqual([["4,650,000", "975,000"], ["3,590,000", "790,000"], ["5,775,000", "1,265,000"], ["14,015,000", "3,030,000"]]);
    expect(s.computed).toBe(true);
    expect(s.formulaOnly).toBe(false);
  });

  it("rumus yang tidak didukung / berputar tetap ditampilkan sebagai rumus, termasuk yang bergantung padanya", async () => {
    const ws: XLSX.WorkSheet = { "!ref": "A1:E1", A1: f("XLOOKUP(1,B1:B1,B1:B1)"), B1: f("A1+1"), C1: f("D1"), D1: f("C1"), E1: { t: "n", v: 7 } };
    const [s] = await readSheets(XLSX, withoutResults({ A: ws }), false);
    expect(s.rows[0].map((c) => c?.text)).toEqual(["=XLOOKUP(1,B1:B1,B1:B1)", "=A1+1", "=D1", "=C1", "7"]);
    expect(s.formulaOnly).toBe(true);
  });

  it("tidak menghitung jumlah bila sebagian baris tidak dibaca", async () => {
    const n = MAX_ROWS + 200;
    const ws = XLSX.utils.aoa_to_sheet(Array.from({ length: n }, () => [1]));
    ws.B1 = f(`SUM(A1:A${n})`);
    ws["!ref"] = `A1:B${n}`;
    const [s] = await readSheets(XLSX, withoutResults({ A: ws }), false);
    expect(s.rows[0][1]?.text).toBe(`=SUM(A1:A${n})`);
  });

  it("aturan hitung rumus", () => {
    const g: Record<string, (string | number | null)[][]> = { "": [["Shopee", 10], ["Tokopedia", 20], ["shopee", 5], [null, "x"]], "Stok Produk": [[42]] };
    const ev = (x: string) => evaluate(x, (s, r, c) => g[s ?? ""]?.[r]?.[c] ?? null);
    expect(ev("2+3*4-6/2")).toBe(11);
    expect(ev("-2^2")).toBe(4); // seperti Excel
    expect(ev("(1+2)*50%")).toBe(1.5);
    expect(ev("SUM(B1:B4)")).toBe(35);
    expect(ev('SUMIF(A1:A4,"Shopee",B1:B4)')).toBe(15);
    expect(ev('COUNTIF(B1:B4,">=10")')).toBe(2);
    expect(ev('SUMIFS(B1:B4,A1:A4,"<>Shopee",B1:B4,">1")')).toBe(20);
    expect(ev("'Stok Produk'!$A$1*2")).toBe(84);
    expect(ev('IF(B1>5,"Aman","Kurang")&"!"')).toBe("Aman!");
    expect(ev("IFERROR(B1/0,0)")).toBe(0);
    expect(ev("IF(B1=0,0,B2/B1)")).toBe(2);
    expect(ev("ROUND(2.675,2)")).toBe(2.68);
    expect(() => ev("B4+1")).toThrow();
    expect(() => ev("NOW()")).toThrow();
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
