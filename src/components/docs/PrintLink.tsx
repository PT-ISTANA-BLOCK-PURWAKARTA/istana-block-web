"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { PrintExtras } from "./PrintPreview";

const PrintPreview = dynamic(() => import("./PrintPreview"), { ssr: false });

/** Tombol "Preview & cetak" untuk halaman cetak (invoice, surat jalan, slip gaji, …): pratinjau di pop-up, tanpa pindah halaman. */
export function PrintLink({ href, title, children = "Preview & cetak", className = "btn btn-ghost btn-sm", disabled, plain, toggle, excel }: PrintExtras & { href: string; /** Judul pop-up & nama berkas PDF. */ title: string; children?: React.ReactNode; className?: string; disabled?: boolean; /** Tanpa ikon (tautan di dalam teks). */ plain?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`${className} doc-print no-print`} disabled={disabled} onClick={() => setOpen(true)}>
        {!plain && <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" /></svg>}
        {children}
      </button>
      {open && <PrintPreview href={href} title={title} toggle={toggle} excel={excel} onClose={() => setOpen(false)} />}
    </>
  );
}
