// Isi berkas Excel / CSV → kisi teks untuk pratinjau lampiran email (permintaan pemilik 26/12/2026).
// Hanya teks tampilan sel yang diambil: rumus, makro, dan tautan di dalam berkas tidak dijalankan.
import type { WorkBook } from "xlsx";
import type { XLSXModule } from "@/lib/ops/excel";

export const MAX_ROWS = 500;
export const MAX_COLS = 40;
export const MAX_BYTES = 10 * 1024 * 1024;

export type GridCell = { text: string; num: boolean; colSpan?: number; rowSpan?: number };
/** null = sel tertutup sel gabungan (merge). */
export type SheetGrid = { name: string; cols: string[]; rows: (GridCell | null)[][]; cut: boolean; formulaOnly: boolean };

/**
 * Berkas buatan program (bukan disimpan dari Excel) sering memuat rumus tanpa hasil. SheetJS membacanya sebagai 0,
 * yang menyesatkan, jadi dicek langsung di XML: ada sel berumus yang nilainya kosong?
 */
async function hasUnsavedFormulas(buf: ArrayBuffer): Promise<boolean> {
  const { strFromU8, unzipSync } = await import("fflate");
  try {
    const files = unzipSync(new Uint8Array(buf), { filter: (f) => /^xl\/worksheets\/[^/]+\.xml$/.test(f.name) && f.originalSize < 50 * 1024 * 1024 });
    return Object.values(files).some((x) => /(<\/f>|<f[^>]*\/>)\s*(<v\s*\/>|<v>\s*<\/v>)?\s*<\/c>/.test(strFromU8(x)));
  } catch { return false; } // .xls lama bukan zip
}

export async function readSheets(XLSX: XLSXModule, buf: ArrayBuffer, isCsv: boolean): Promise<SheetGrid[]> {
  // Satu baris lebih dari batas supaya ketahuan bila terpotong. raw pada CSV: "0812…" tetap teks, tidak jadi angka.
  const opts = { sheetRows: MAX_ROWS + 1, sheetStubs: true, dateNF: "dd/mm/yyyy" };
  const wb: WorkBook = isCsv
    ? XLSX.read(new TextDecoder("utf-8").decode(buf), { ...opts, type: "string", raw: true })
    : XLSX.read(new Uint8Array(buf), { ...opts, type: "array" });
  const unsaved = !isCsv && (await hasUnsavedFormulas(buf));
  const out: SheetGrid[] = [];
  wb.SheetNames.forEach((name, i) => {
    if (wb.Workbook?.Sheets?.[i]?.Hidden) return;
    const ws = wb.Sheets[name];
    if (!ws?.["!ref"]) { out.push({ name, cols: [], rows: [], cut: false, formulaOnly: false }); return; }
    const full = XLSX.utils.decode_range(ws["!fullref"] ?? ws["!ref"]);
    const { e } = XLSX.utils.decode_range(ws["!ref"]);
    const nR = Math.min(e.r + 1, MAX_ROWS), nC = Math.min(e.c + 1, MAX_COLS);
    let formulaOnly = false;
    const rows: (GridCell | null)[][] = Array.from({ length: nR }, (_, r) => Array.from({ length: nC }, (_, c) => {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (!cell) return { text: "", num: false };
      if (cell.f && (cell.v == null || (unsaved && cell.v === 0))) { formulaOnly = true; return { text: `=${cell.f}`, num: false }; }
      return { text: cell.v == null ? "" : String(cell.w ?? cell.v), num: cell.t === "n" };
    }));
    for (const { s, e: x } of ws["!merges"] ?? []) {
      const head = rows[s.r]?.[s.c];
      if (!head) continue;
      const r2 = Math.min(x.r, nR - 1), c2 = Math.min(x.c, nC - 1);
      for (let r = s.r; r <= r2; r++) for (let c = s.c; c <= c2; c++) if (r !== s.r || c !== s.c) rows[r][c] = null;
      head.rowSpan = r2 - s.r + 1;
      head.colSpan = c2 - s.c + 1;
    }
    out.push({ name, cols: Array.from({ length: nC }, (_, c) => XLSX.utils.encode_col(c)), rows, cut: full.e.r + 1 > nR || full.e.c + 1 > nC, formulaOnly });
  });
  return out;
}
