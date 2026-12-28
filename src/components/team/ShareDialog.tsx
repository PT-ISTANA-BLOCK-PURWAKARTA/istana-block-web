"use client";

import "@/app/internal/pesan/pesan.css";
import { useEffect, useRef, useState } from "react";
import { MAX_BODY, type Person, type RoomView } from "@/lib/team/core";
import { teamPost } from "./post";

type Target = { key: string; room?: string; person?: number; name: string; note: string };

/** Pilih tujuan (grup dulu, lalu orang), tulis catatan bila perlu, kirim. */
export default function ShareDialog({ href, title, initialNote = "", onClose }: { href: string; title: string; initialNote?: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState<Target[] | null>(null);
  const [to, setTo] = useState<Target | null>(null);
  const [q, setQ] = useState("");
  const [note, setNote] = useState(initialNote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ room: string; name: string } | null>(null);
  const nonce = useRef(""); // kiriman ulang setelah gagal memakai kode yang sama, jadi tidak dobel
  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const d = (await (await fetch("/api/pesan?tujuan=1")).json()) as { ok?: boolean; error?: string; rooms: RoomView[]; people: Person[] };
        if (!alive) return;
        if (!d.ok) throw new Error(d.error);
        setList([
          ...d.rooms.filter((r) => r.kind === "grup").map((r) => ({ key: r.id, room: r.id, name: r.name, note: "Grup" })),
          ...d.people.map((p) => ({ key: `u${p.id}`, person: p.id, name: p.name, note: p.title })),
        ]);
      } catch (e) { if (alive) { setList([]); setError((e instanceof Error && e.message) || "Daftar gagal dimuat. Tutup lalu coba lagi."); } }
    })();
    return () => { alive = false; };
  }, []);

  async function send() {
    if (!to || busy) return;
    setBusy(true); setError("");
    nonce.current ||= crypto.randomUUID();
    try {
      const room = to.room ?? (await teamPost<{ ruang: string }>({ act: "pribadi", id: to.person })).ruang;
      const form = new FormData();
      form.set("ruang", room); form.set("isi", [note.trim(), window.location.origin + href].filter(Boolean).join("\n")); form.set("kode", nonce.current);
      await teamPost(form);
      setSent({ room, name: to.name });
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal mengirim. Coba lagi."); } finally { setBusy(false); }
  }
  const shown = (list ?? []).filter((t) => `${t.name} ${t.note}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <dialog ref={ref} className="tc-dialog no-print" aria-labelledby="tc-share" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <h2 id="tc-share">{sent ? "Terkirim" : title}</h2>
        {sent ? <p role="status" style={{ margin: 0 }}>Sudah dikirim ke <b>{sent.name}</b>.</p> : (
          <>
            <input type="search" placeholder="Cari grup atau nama" aria-label="Cari grup atau nama" value={q} onChange={(e) => setQ(e.target.value)} />
            <ul className="tc-people" aria-busy={!list}>
              {shown.map((t) => (
                <li key={t.key}><label><input type="radio" name="tujuan" checked={to?.key === t.key} onChange={() => { nonce.current = ""; setTo(t); }} /><span><b>{t.name}</b><small>{t.note}</small></span></label></li>
              ))}
              {!shown.length && <li className="tc-empty">{list ? "Nama tidak ditemukan." : "Memuat…"}</li>}
            </ul>
            <label className="tc-field">Catatan (boleh kosong)<textarea rows={2} maxLength={MAX_BODY - 600} value={note} onChange={(e) => { nonce.current = ""; setNote(e.target.value); }} /></label>
          </>
        )}
        {error && <p className="tc-note is-error" role="alert">{error}</p>}
        <div className="tc-dlg-foot">
          <small>{sent ? "" : "Hanya yang punya akses bisa membuka dokumennya."}</small><span />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => ref.current?.close()}>Tutup</button>
          {sent ? <a className="btn btn-blue btn-sm" href={`/internal/pesan?r=${sent.room}`}>Buka percakapan</a>
            : <button type="submit" className="btn btn-blue btn-sm" disabled={!to || busy}>{busy ? "Mengirim…" : "Kirim"}</button>}
        </div>
      </form>
    </dialog>
  );
}
