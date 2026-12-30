"use client";

import { useEffect, useRef, useState } from "react";
import { paperOf, SHEETS, sheetsToPdf } from "@/lib/pagePdf";
import { saveBlob } from "@/lib/styledExcel";
import { HALF_HINT, PaperDialog } from "./PaperDialog";

/** Di dalam pop-up: tombol halaman cetak disembunyikan (kecuali isian seperti pilihan tanda tangan), sisanya sama persis dengan yang dicetak. */
const EMBED = "@media screen { html, body { background: #e2e8f0 !important; } html { overflow: hidden; } .print-wrap { padding: 14px 12px !important; } .print-tools > :not(form) { display: none !important; } .print-tools:not(:has(> form)) { display: none !important; } .print-wrap > p.no-print, .print-page .no-print { display: none !important; } }";

export type PrintExtras = {
  /** Centang tambahan yang memuat ulang dokumen dengan `query` (mis. "rincian=1"). */
  toggle?: { label: string; query: string };
  /** Tombol "Unduh Excel"; menerima keadaan centang. */
  excel?: (on: boolean) => Promise<void>;
};

export default function PrintPreview({ href, title, toggle, excel, onClose }: PrintExtras & { href: string; title: string; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [a4, setA4] = useState(false);
  const [on, setOn] = useState(false);
  const query = [on && toggle?.query, a4 && "kertas=a4"].filter(Boolean).join("&");
  const src = query ? `${href}${href.includes("?") ? "&" : "?"}${query}` : href;
  const [ready, setReady] = useState(false);
  const [size, setSize] = useState({ w: 830, h: 900 });
  const [half, setHalf] = useState(false);
  const [kop, setKop] = useState<boolean | null>(null); // null = dokumen ini tidak punya pilihan kop
  const [polos, setPolos] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const kertas = /\/cetak\/(invoice\/[^/?]+|tagihan-do\/[^/?]+)(\?|$)/.test(href);

  const measure = () => {
    const doc = frame.current?.contentDocument;
    const wraps = doc ? [...doc.querySelectorAll(".print-wrap")] : [];
    if (doc && wraps.length) { setHalf(paperOf(doc).w > paperOf(doc).h && paperOf(doc).w === 210); setSize({ w: Math.round((paperOf(doc).w * 96) / 25.4) + 36, h: Math.max(400, Math.ceil(Math.max(...wraps.map((el) => el.getBoundingClientRect().bottom + doc.defaultView!.scrollY)))) }); }
  };
  const load = () => {
    const doc = frame.current?.contentDocument, wrap = doc?.querySelector<HTMLElement>(".print-wrap");
    if (!doc || !wrap) return setError("Dokumen tidak bisa dibuka. Coba lagi, atau masuk ulang bila sesi sudah berakhir.");
    setError(null);
    doc.head.appendChild(Object.assign(doc.createElement("style"), { textContent: EMBED }));
    setKop(wrap.hasAttribute("data-kop") ? true : null);
    setReady(true);
    measure();
  };
  useEffect(() => {
    if (!ready) return;
    if (kop !== null) frame.current?.contentDocument?.querySelector(".print-wrap")?.classList.toggle("polos", polos);
    const timers = [50, 600, 1500].map((ms) => setTimeout(measure, ms));
    return () => timers.forEach(clearTimeout);
  }, [ready, polos, kop, src]);

  const pdf = async () => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    setBusy("PDF…");
    setError(null);
    try {
      const name = `${title.replace(/[\\/:*?"<>|]/g, "-")}${kop && polos ? " (tanpa kop)" : ""}.pdf`;
      saveBlob(await sheetsToPdf(doc, [...doc.querySelectorAll<HTMLElement>(SHEETS)], name, (n, all) => setBusy(`PDF ${n}/${all}…`)), name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF gagal dibuat. Coba lagi.");
    } finally {
      setBusy(null);
    }
  };
  const xlsx = async () => {
    setBusy("Excel…");
    setError(null);
    try { await excel!(on); } catch (e) { setError(e instanceof Error ? e.message : "Excel gagal dibuat. Coba lagi."); } finally { setBusy(null); }
  };
  const print = () => { const w = frame.current?.contentWindow; w?.focus(); w?.print(); };
  const pick = <T,>(value: T, options: [T, string][], set: (v: T) => void) => (
    <span className="seg">{options.map(([v, label]) => <button key={label} type="button" className={`seg-btn${v === value ? " is-on" : ""}`} aria-pressed={v === value} onClick={() => set(v)}>{label}</button>)}</span>
  );

  return (
    <PaperDialog
      title={title}
      note={kop === null ? `Periksa dokumen di bawah, lalu unduh PDF${excel ? " / Excel" : ""} atau cetak.` : "Pilih pakai kop surat atau kosongan, lalu unduh PDF atau cetak."}
      hint={half ? HALF_HINT : undefined}
      width={size.w}
      height={size.h}
      onClose={onClose}
      frame={{ ref: frame, src, onLoad: load }}
      tools={<>
        <button type="button" className="btn btn-blue btn-sm" disabled={!ready || busy !== null} onClick={pdf}>{busy?.startsWith("PDF") ? busy : "Unduh PDF"}</button>
        {excel && <button type="button" className="btn btn-ghost btn-sm doc-xl" disabled={busy !== null} onClick={xlsx}>{busy?.startsWith("Excel") ? "Menyiapkan…" : "Unduh Excel"}</button>}
        <button type="button" className="btn btn-ghost btn-sm" disabled={!ready || busy !== null} onClick={print}>Cetak</button>
        {kop !== null && pick(polos, [[false, "Pakai kop surat"], [true, "Kosongan"]], setPolos)}
        {kertas && pick(a4, [[false, "Setengah A4"], [true, "A4 penuh"]], (v) => { setReady(false); setA4(v); })}
        {toggle && <label className="doc-check"><input type="checkbox" checked={on} disabled={busy !== null} onChange={(e) => { setReady(false); setOn(e.target.checked); }} /> {toggle.label}</label>}
      </>}
      extra={error && <p className="small text-bahaya" role="alert">{error}</p>}
    />
  );
}
