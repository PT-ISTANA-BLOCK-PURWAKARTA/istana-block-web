"use client";

import { useEffect, useRef, useState } from "react";
import { DOC_LABEL, type DocItem, type DocType } from "@/lib/team/core";

/** Pilih dokumen aplikasi untuk ditempel di pesan sebagai kartu. */
export function DocPicker({ onClose, onPick }: { onClose: () => void; onPick: (href: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [type, setType] = useState<DocType>("uji");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<DocItem[] | null | "muat" | "gagal">("muat");
  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => {
    let alive = true;
    setItems("muat");
    const timer = setTimeout(async () => {
      try {
        const d = (await (await fetch(`/api/pesan?dokumen=${type}&cari=${encodeURIComponent(q)}`)).json()) as { ok?: boolean; items?: DocItem[] | null };
        if (alive) setItems(d.ok ? d.items ?? null : "gagal");
      } catch { if (alive) setItems("gagal"); }
    }, q ? 300 : 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [type, q]);
  return (
    <dialog ref={ref} className="tc-dialog" aria-labelledby="tc-doc" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <form onSubmit={(e) => e.preventDefault()}>
        <h2 id="tc-doc">Bagikan dokumen</h2>
        <div className="tc-tpl" role="group" aria-label="Jenis dokumen">
          {(Object.keys(DOC_LABEL) as DocType[]).map((t) => <button key={t} type="button" aria-pressed={t === type} className={`btn btn-sm ${t === type ? "btn-blue" : "btn-ghost"}`} onClick={() => setType(t)}>{DOC_LABEL[t]}</button>)}
        </div>
        <input type="search" placeholder="Cari nomor, nama, atau mutu" aria-label="Cari dokumen" value={q} onChange={(e) => setQ(e.target.value)} />
        <ul className="tc-people" aria-busy={items === "muat"}>
          {Array.isArray(items) && items.map((d) => <li key={d.href}><button type="button" onClick={() => onPick(d.href)}><b>{d.title}</b><small>{d.note}</small></button></li>)}
          {!Array.isArray(items) && <li className="tc-empty">{items === "muat" ? "Memuat…" : items === "gagal" ? "Gagal memuat. Coba lagi." : `Akun Anda tidak punya akses ke ${DOC_LABEL[type]}.`}</li>}
          {Array.isArray(items) && !items.length && <li className="tc-empty">Tidak ada dokumen yang cocok.</li>}
        </ul>
        <div className="tc-dlg-foot"><small>Hanya yang punya akses bisa membukanya.</small><span /><button type="button" className="btn btn-ghost btn-sm" onClick={() => ref.current?.close()}>Tutup</button></div>
      </form>
    </dialog>
  );
}
