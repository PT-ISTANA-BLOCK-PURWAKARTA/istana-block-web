"use client";

import { useRef, useState, type RefObject } from "react";
import type { Workbook } from "exceljs";
import type { Deliver } from "@/lib/styledExcel";
import { DocPreview } from "./DocPreview";
import "./docs.css";

type Doc = { workbook: Workbook; fileName: string };
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const EYE = "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z";
const DOWN = "M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3";

/**
 * Dua tombol untuk tiap dokumen yang bisa diunduh: "Preview & cetak" (pop-up: unduh PDF, unduh Excel, cetak) dan Excel langsung.
 * `run` menyusun buku kerja lalu menyerahkannya ke `deliver`; lemparkan Error untuk menampilkan pesan.
 */
export function DocButtons({ run, a5, disabled, excelLabel = "Excel", previewLabel = "Preview & cetak", anchor, className = "" }: { run: (deliver: Deliver, step: (text: string) => void) => Promise<void>; /** Kertas awal pop-up setengah A4 (A5 landscape), bukan A4 penuh. */ a5?: boolean; disabled?: boolean; excelLabel?: string; previewLabel?: string; anchor?: RefObject<HTMLSpanElement | null>; className?: string }) {
  const [busy, setBusy] = useState<"lihat" | "unduh" | null>(null);
  const [step, setStep] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [doc, setDoc] = useState<Doc | null>(null);
  const own = useRef<HTMLSpanElement>(null);

  const start = (mode: "lihat" | "unduh") => async () => {
    setBusy(mode);
    setError(null);
    setStep("");
    try {
      await run(mode === "lihat" ? (workbook, fileName) => setDoc({ workbook, fileName }) : (await import("@/lib/styledExcel")).saveWorkbook, setStep);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Gagal menyiapkan dokumen. Coba lagi.");
    } finally {
      setBusy(null);
    }
  };
  const wait = step || "Menyiapkan…";

  return (
    <span ref={anchor ?? own} className={`doc-btns no-print ${className}`}>
      <button type="button" className="btn btn-ghost btn-sm" disabled={disabled || busy !== null} onClick={start("lihat")}><Icon d={EYE} /> {busy === "lihat" ? wait : previewLabel}</button>
      <button type="button" className="btn btn-ghost btn-sm doc-xl" disabled={disabled || busy !== null} onClick={start("unduh")}><Icon d={DOWN} /> {busy === "unduh" ? wait : excelLabel}</button>
      {error && <span className="small text-bahaya" role="alert">{error}</span>}
      {doc && <DocPreview {...doc} a5={a5} onClose={() => setDoc(null)} />}
    </span>
  );
}
