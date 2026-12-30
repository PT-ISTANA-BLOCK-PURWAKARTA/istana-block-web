"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Workbook } from "exceljs";
import { LAND, MAX_ROWS, PAGE_CSS, pagesToPdf, renderPages, type Rendered } from "@/lib/docPages";
import { saveBlob, saveWorkbook } from "@/lib/styledExcel";
import { HALF_HINT, PaperDialog } from "./PaperDialog";

const SHELL = `<!doctype html><html lang="id"><head><meta charset="utf-8"><style>${PAGE_CSS}</style></head><body></body></html>`;

/** Pop-up pratinjau dokumen Excel di kertas A4: unduh PDF, unduh Excel, atau cetak. */
export function DocPreview({ workbook, fileName, a5 = false, onClose }: { workbook: Workbook; fileName: string; a5?: boolean; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null), view = useRef<{ box: HTMLDivElement; scale: number } | null>(null);
  const [result, setResult] = useState<Rendered | null>(null);
  const [height, setHeight] = useState(LAND.h);
  const [half, setHalf] = useState(a5);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const title = fileName.replace(/\.xlsx$/i, "");

  const draw = useCallback(() => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    try {
      doc.title = title;
      const next = renderPages(doc, workbook, half);
      setHeight(doc.documentElement.scrollHeight);
      setResult(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pratinjau gagal dibuat.");
    }
  }, [workbook, title, half]);

  useEffect(() => { if (frame.current?.contentDocument?.querySelector("style")) draw(); }, [draw]);

  const task = (label: string, work: () => Promise<void>) => async () => {
    setBusy(label);
    setError(null);
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : "Gagal. Coba lagi."); } finally { setBusy(null); }
  };
  const pdf = task("PDF…", async () => {
    const pages = result!.pages;
    saveBlob(await pagesToPdf(pages, `${title}.pdf`, (n) => setBusy(`PDF ${n}/${pages.length}…`)), `${title}.pdf`);
  });
  const excel = task("Excel…", async () => { await saveWorkbook(workbook, fileName); });
  const print = () => { const w = frame.current?.contentWindow; w?.focus(); w?.print(); };
  const jump = (page: HTMLElement) => view.current?.box.scrollTo({ top: Math.max(0, (page.offsetTop - 8) * view.current.scale), behavior: "smooth" });

  return (
    <PaperDialog
      title={title}
      note={`Periksa dokumen di bawah, lalu unduh PDF / Excel atau cetak.${result ? ` ${result.pages.length} halaman.` : ""}`}
      hint={half ? HALF_HINT : undefined}
      width={LAND.w + 28}
      height={height}
      onClose={onClose}
      view={view}
      frame={{ ref: frame, srcDoc: SHELL, onLoad: draw }}
      tools={<>
        <button type="button" className="btn btn-blue btn-sm" disabled={!result || busy !== null} onClick={pdf}>{busy?.startsWith("PDF") ? busy : "Unduh PDF"}</button>
        <button type="button" className="btn btn-ghost btn-sm doc-xl" disabled={busy !== null} onClick={excel}>{busy?.startsWith("Excel") ? "Menyiapkan…" : "Unduh Excel"}</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!result || busy !== null} onClick={print}>Cetak</button>
        <span className="seg">{([[true, "Setengah A4"], [false, "A4 penuh"]] as const).map(([v, label]) => <button key={label} type="button" className={`seg-btn${half === v ? " is-on" : ""}`} aria-pressed={half === v} disabled={busy !== null} onClick={() => setHalf(v)}>{label}</button>)}</span>
      </>}
      extra={<>
        {error && <p className="small text-bahaya" role="alert">{error}</p>}
        {result && result.cut.length > 0 && <p className="small text-bahaya">Pratinjau, PDF & cetak hanya memuat {MAX_ROWS.toLocaleString("id-ID")} baris pertama lembar {result.cut.join(", ")}. Excel tetap lengkap.</p>}
        {result && result.sheets.length > 1 && <div className="doc-tabs">{result.sheets.map((s) => <button key={s.name} type="button" onClick={() => jump(s.page)}>{s.name}</button>)}</div>}
      </>}
    />
  );
}
