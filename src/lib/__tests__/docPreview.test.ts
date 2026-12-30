import ExcelJS from "exceljs";
import * as XLSX from "xlsx";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { downloadFormFile, revisionOf, statusFill } from "@/components/ops/iso/isoExcel";
import { dateText, footerParts, numberText, valueText } from "@/lib/docFormat";
import { downloadWorkbook } from "@/lib/ops/excel";
import { FORM_BY_CODE, ISO_CODES } from "@/lib/ops/shared/isoForms";
import { brandOf, newWorkbook, styleAuditWorkbook } from "@/lib/styledExcel";

beforeAll(() => {
  vi.stubGlobal("window", { ExcelJS, location: { origin: "http://localhost" } });
  vi.stubGlobal("fetch", () => Promise.reject(new Error("tanpa logo")));
});
const meta = { from: "2026-12-01", to: "2026-12-30", printedBy: "Uji", printedAt: new Date("2026-12-30T03:00:00Z") };
const text = (v: unknown) => valueText(v);
/** Bangun lewat jalur asli, lalu simpan & baca ulang seperti membuka berkas di Excel. */
async function reopen(make: (deliver: (wb: ExcelJS.Workbook, name: string) => Promise<void>) => Promise<void>) {
  const out = { name: "", wb: new ExcelJS.Workbook() };
  await make(async (wb, name) => { out.name = name; await out.wb.xlsx.load((await wb.xlsx.writeBuffer()) as ArrayBuffer); });
  return out;
}

describe("Excel form ISO", () => {
  it.each(ISO_CODES)("%s: kop di baris 1, judul kolom baris 4, data mulai baris 6", async (code) => {
    const form = FORM_BY_CODE[code];
    const { name, wb } = await reopen((deliver) => downloadFormFile(form, [{ number: null, values: { [form.dateKey]: "2026-12-05" } }], meta, deliver));
    const ws = wb.getWorksheet(code)!;
    expect(name).toBe(form.fileName);
    expect(text(ws.getCell("A1").value)).toMatch(/^PT\. ISTANA BLOCK PURWAKARTA\n.*\n.*Pasawahan/);
    expect(text(ws.getCell("A2").value)).toContain(`Rev. ${revisionOf(code)[0]}  |  Tgl Terbit: ${revisionOf(code)[1]}`);
    expect(ws.getCell("A4").value).toBe(form.numberLabel);
    expect(ws.getCell("A6").value).toBe(1);
    const official = [...form.columns.filter((c) => !c.extra), ...form.columns.filter((c) => c.extra)];
    const at = official.findIndex((c) => c.key === form.dateKey) + 2;
    expect(ws.getRow(4).getCell(at).value).toBe(official[at - 2].label);
    expect((ws.getRow(6).getCell(at).value as Date).toISOString()).toBe("2026-12-05T00:00:00.000Z");
    expect(ws.pageSetup.printTitlesRow).toBe("4:4");
  });
  it("mewarnai status seperti file form", () => {
    expect([statusFill("LULUS"), statusFill("Pending"), statusFill("Open"), statusFill("lain"), statusFill(3)]).toEqual(["FFC6EFCE", "FFFFEB9C", "FFFFC7CE", null, null]);
  });
});

describe("Excel umum berkop", () => {
  it("kop, judul, lalu tabel; tanggal & angka tidak bergeser", async () => {
    const { name, wb } = await reopen((deliver) => downloadWorkbook("Uji", [{ name: "Data", title: "Laporan uji", subtitle: "Des", columns: [{ key: "t", header: "Tanggal" }, { key: "n", header: "Nilai" }, { key: "s", header: "Teks" }], rows: [{ t: new Date(2026, 11, 5, 14, 30), n: 1250000.5, s: undefined }] }], { deliver }));
    const ws = wb.getWorksheet("Data")!;
    expect(name).toBe("Uji.xlsx");
    expect(ws.getCell("B1").value).toBe("PT. ISTANA BLOCK PURWAKARTA");
    let head = 0;
    ws.eachRow((row, r) => { if (row.getCell(1).value === "Tanggal") head = r; });
    expect(head).toBeGreaterThan(5);
    expect(valueText(ws.getCell(head + 1, 1).value, "dd/mm/yyyy hh:mm")).toBe("05/12/2026 14:30");
    expect(ws.getCell(head + 1, 2).value).toBe(1250000.5);
    expect(ws.getCell(head + 1, 2).numFmt).toBe("#,##0.00");
  });
  it("kop IBN untuk laporan IBN", () => {
    expect(brandOf("CV. Istana Bangun Nusantara").name).toBe("CV. ISTANA BANGUN NUSANTARA");
    expect(brandOf("PT. Istana Block Purwakarta").name).toBe("PT. ISTANA BLOCK PURWAKARTA");
  });
  it("paket audit: isi & nomor baris tetap, baris 1 menjadi kop", async () => {
    const book = XLSX.utils.book_new(), sheet = XLSX.utils.aoa_to_sheet([["PT. X"], ["JUDUL"], ["Periode"], ["Dicetak"], [], ["Kode", "Nilai"], ["110", 5000]]);
    sheet["!merges"] = [0, 1, 2, 3].map((r) => ({ s: { r, c: 0 }, e: { r, c: 1 } }));
    XLSX.utils.book_append_sheet(book, sheet, "Ringkasan");
    const wb = await newWorkbook();
    await wb.xlsx.load(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
    await styleAuditWorkbook(wb);
    const { wb: again } = await reopen((deliver) => deliver(wb, "a.xlsx"));
    const ws = again.getWorksheet("Ringkasan")!;
    expect(text(ws.getCell("A1").value)).toContain("PT. ISTANA BLOCK PURWAKARTA");
    expect([ws.getCell("A2").value, ws.getCell("A6").value, ws.getCell("B7").value]).toEqual(["JUDUL", "Kode", 5000]);
  });
});

describe("format pratinjau", () => {
  it("angka & tanggal seperti Excel Indonesia", () => {
    expect(numberText(1234567, "#,##0")).toBe("1.234.567");
    expect(numberText(-1234, '#,##0;(#,##0);"-"')).toBe("(1.234)");
    expect(numberText(0, '#,##0;(#,##0);"-"')).toBe("-");
    expect(numberText(0.123, "0.0%")).toBe("12,3%");
    expect(numberText(0.05, "+0.0%;-0.0%;0.0%")).toBe("+5,0%");
    expect(numberText(12.5)).toBe("12,5");
    expect(numberText(-2.5, "0.00")).toBe("-2,50");
    expect(dateText(new Date(Date.UTC(2026, 11, 5, 14, 7)), "dddd, dd/mm/yyyy hh:mm")).toBe("Sabtu, 05/12/2026 14:07");
  });
  it("rumus memakai hasilnya; footer terbagi tiga", () => {
    expect(valueText({ formula: "A1", result: 3 })).toBe("3");
    expect(footerParts("&L&8Kiri&CHalaman &P dari &N&R&7Kanan", 2, 5, "x")).toEqual(["Kiri", "Halaman 2 dari 5", "Kanan"]);
  });
});
