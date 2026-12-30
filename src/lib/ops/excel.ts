// Ekspor Excel di sisi klien: berkop surat perusahaan (ExcelJS, lib/styledExcel); SheetJS untuk membaca berkas & paket audit. Aman dipakai di komponen "use client"; TANPA server-only.
// Pustaka xlsx dimuat dinamis saat tombol ditekan dari aset statis /vendor (lihat loadXlsx), sehingga tidak masuk
// bundel awal maupun bundel server Worker (batas 3 MB terkompresi di Workers Free).

import type { Brand, Cell, Column, Deliver } from "@/lib/styledExcel";

export type XLSXModule = typeof import("xlsx");

/** Salinan node_modules/xlsx/xlsx.mjs; ganti berkas & versinya bersamaan bila xlsx di package.json dinaikkan. */
const XLSX_URL = "/vendor/xlsx-0.20.3.mjs";

/**
 * Muat SheetJS di browser tanpa ikut dibundel. URL dibentuk saat jalan (location.origin) supaya webpack
 * (webpackIgnore) maupun esbuild OpenNext tidak mencoba me-resolve-nya sebagai modul.
 */
export function loadXlsx(): Promise<XLSXModule> {
  return import(/* webpackIgnore: true */ new URL(XLSX_URL, window.location.origin).href);
}

export type SheetColumn = {
  /** Kunci di setiap baris data. */
  key: string;
  /** Judul kolom. */
  header: string;
  /** Lebar kolom (karakter); kosong = menyesuaikan isi. */
  width?: number;
};

export type SheetData = {
  /** Nama sheet (maks 31 huruf, tanpa : \ / ? * [ ]). */
  name: string;
  /** Judul di bawah kop surat (kosong = nama sheet). */
  title?: string;
  subtitle?: string;
  /** Kop surat (kosong = PT. Istana Block Purwakarta). */
  brand?: Brand;
  columns: SheetColumn[];
  rows: Record<string, unknown>[];
};

const cellLength = (v: unknown) => (v instanceof Date ? 16 : String(v ?? "").length);
/** Jam dinding perangkat → tanggal Excel tanpa geser zona waktu. */
const wallClock = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
/** Lebar minimum (karakter) supaya alamat di kop surat tidak terpotong. */
const MIN_WIDTH = 96;

/** Buat berkas .xlsx berkop dari beberapa sheet, lalu serahkan ke `deliver` (unduh atau pratinjau). fileName berakhiran .xlsx. */
export async function downloadWorkbook(fileName: string, sheets: SheetData[], options: { dateNF?: string; deliver?: Deliver } = {}) {
  const X = await import("@/lib/styledExcel");
  const dateNF = options.dateNF ?? "dd/mm/yyyy hh:mm";
  const wb = await X.newWorkbook();
  for (const s of sheets.length ? sheets : [{ name: "Data", columns: [{ key: "x", header: "Data" }], rows: [] } as SheetData]) {
    const columns = s.columns.map((c): Column => {
      const values = s.rows.map((r) => r[c.key]);
      const numbers = values.filter((v): v is number => typeof v === "number");
      return {
        header: c.header,
        width: c.width ?? Math.min(values.reduce<number>((n, v) => Math.max(n, cellLength(v)), Math.max(c.header.length, 6)) + 2, 50),
        numFmt: numbers.some((v) => Math.abs(v) >= 10_000) ? (numbers.every(Number.isInteger) ? "#,##0" : "#,##0.00") : undefined,
      };
    });
    const total = columns.reduce((n, c) => n + c.width!, 0);
    if (total < MIN_WIDTH) for (const c of columns) c.width = Math.round((c.width! * MIN_WIDTH) / total);
    const ws = X.addSheet(wb, s.name || "Sheet", total > 105);
    const head = await X.addLetterhead(wb, ws, columns.length, s.title ?? s.name, s.subtitle, s.brand);
    X.addTable(ws, head, columns, s.rows.map((r) => s.columns.map((c): Cell => {
      const v = r[c.key];
      if (v instanceof Date) return wallClock(v);
      if (typeof v === "number") return Math.round(v * 1e6) / 1e6;
      return typeof v === "string" ? v : typeof v === "boolean" ? (v ? "Ya" : "Tidak") : v == null ? null : String(v);
    })), { dateFormat: dateNF, autoFilter: true });
    ws.pageSetup.printTitlesRow = `${head}:${head}`;
  }
  await (options.deliver ?? X.saveWorkbook)(wb, /\.xlsx$/i.test(fileName) ? fileName : `${fileName}.xlsx`);
}
