"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./docs.css";

/** Petunjuk cetak setengah A4 (lihat components/erp/A5Page.tsx). */
export const HALF_HINT = "Cetak setengah A4: masukkan kertas A5 melebar, lalu di jendela cetak pilih kertas A4, tegak (Portrait), skala 100% / Default.";

/** Kerangka pop-up dokumen: judul, tombol, lalu kertas (iframe) yang diperkecil selebar layar. */
export function PaperDialog({ title, note, hint, tools, extra, width, height, onClose, frame, view }: { title: string; note: React.ReactNode; hint?: string; tools: React.ReactNode; extra?: React.ReactNode; width: number; height: number; onClose: () => void; frame: React.IframeHTMLAttributes<HTMLIFrameElement> & { ref: React.Ref<HTMLIFrameElement> }; /** Kotak yang bisa digulir + skala saat ini (untuk lompat ke lembar). */ view?: React.RefObject<{ box: HTMLDivElement; scale: number } | null> }) {
  const dialog = useRef<HTMLDialogElement>(null), box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    return () => { if (d?.open) d.close(); };
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // HP: diperkecil selebar layar, tetapi paling kecil 38% (selebihnya geser ke samping).
    const fit = () => setScale(Math.min(1, Math.max(0.38, el.clientWidth / width)));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [width]);
  useEffect(() => { if (view && box.current) view.current = { box: box.current, scale }; }, [view, scale]);

  return createPortal(
    <dialog ref={dialog} className="doc-dialog" aria-label={title} onClose={() => { if (!dialog.current?.open) onClose(); }} onClick={(e) => { if (e.target === dialog.current) onClose(); }}>
      <div className="doc-in">
        <button type="button" className="doc-close" onClick={onClose} aria-label="Tutup">✕</button>
        <h2>{title}</h2>
        <p className="small muted">{note}{hint && <> <b>{hint}</b></>}</p>
        <div className="doc-tools">{tools}</div>
        {extra}
        <div className="doc-view" ref={box}>
          <div style={{ width: width * scale, height: height * scale, margin: "0 auto", overflow: "hidden" }}>
            <iframe {...frame} title={`Pratinjau ${title}`} style={{ width, height, border: 0, transform: `scale(${scale})`, transformOrigin: "0 0", display: "block" }} />
          </div>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
