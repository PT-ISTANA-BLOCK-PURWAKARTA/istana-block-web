"use client";
// Pratinjau lampiran Word (.docx) di email: digambar per halaman di dalam bingkai terkunci (lihat lib/mail/docx).
import { useEffect, useRef, useState } from "react";
import { DOCX_MAX_BYTES, DOCX_SANDBOX, DOCX_SHELL, fitDocx, renderDocx } from "@/lib/mail/docx";

export function DocxPreview({ src, size }: { src: string; size: number }) {
  const tooBig = size > DOCX_MAX_BYTES;
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<"memuat" | "jadi" | "kurang" | "gagal">("memuat");

  // Bingkai bisa selesai dimuat sebelum React memasang onLoad.
  useEffect(() => { if (frame.current?.contentDocument?.querySelector("meta[http-equiv]") && frame.current.contentDocument.readyState === "complete") setReady(true); }, []);

  useEffect(() => {
    if (tooBig || !ready) return;
    let live = true;
    setState("memuat");
    (async () => {
      try {
        const res = await fetch(src, { credentials: "same-origin" });
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.arrayBuffer();
        if (!live || !frame.current) return;
        const missing = await renderDocx(frame.current, data);
        if (live) setState(missing ? "kurang" : "jadi");
      } catch {
        if (live) setState("gagal");
      }
    })();
    const onResize = () => { if (frame.current) fitDocx(frame.current); };
    window.addEventListener("resize", onResize);
    return () => { live = false; window.removeEventListener("resize", onResize); };
  }, [src, tooBig, ready]);

  if (tooBig) return <p className="mail-sheet-note">Berkas terlalu besar untuk pratinjau. Silakan unduh.</p>;
  return (
    <>
      {state === "memuat" && <p className="mail-sheet-note">Memuat pratinjau…</p>}
      {state === "kurang" && <p className="mail-sheet-note mail-sheet-warn" role="alert">⚠️ Sebagian gambar atau kotak teks di dokumen ini tidak bisa ditampilkan di pratinjau. Unduh untuk melihat isi lengkapnya.</p>}
      {state === "gagal"
        ? <p className="mail-sheet-note" role="alert">Berkas ini tidak bisa ditampilkan (rusak atau dikunci kata sandi). Silakan unduh.</p>
        : <iframe ref={frame} srcDoc={DOCX_SHELL} sandbox={DOCX_SANDBOX} title="Pratinjau dokumen Word" className="mail-preview-pdf" onLoad={() => setReady(true)} />}
      {state === "jadi" && <p className="mail-sheet-note">Tata letak bisa sedikit berbeda dari Word. Unduh untuk tampilan persisnya.</p>}
    </>
  );
}
