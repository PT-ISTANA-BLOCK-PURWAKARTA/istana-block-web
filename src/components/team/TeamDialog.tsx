"use client";

import { useEffect, useRef, useState } from "react";
import { GROUP_TEMPLATES, type Person, type RoomView } from "@/lib/team/core";
import { teamPost } from "./TeamChat";

/** Pesan pribadi baru, grup baru, atau anggota grup (diubah oleh pembuat grup / pemilik). */
export function TeamDialog({ mode, me, people, room, members, onClose, onDone }: {
  mode: "baru" | "grup" | "info"; me: { id: number; owner: boolean }; people: Person[]; room: RoomView | null; members: number[];
  onClose: () => void; onDone: (roomId: string | null) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const others = people.filter((p) => p.id !== me.id);
  const [q, setQ] = useState("");
  const [name, setName] = useState(room?.name ?? "");
  const [picked, setPicked] = useState(new Set(members.filter((m) => m !== me.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editable = mode === "grup" || (mode === "info" && !!room && (room.createdBy === me.id || me.owner));
  useEffect(() => { ref.current?.showModal(); }, []);

  async function act(body: object, leave = false) {
    setBusy(true); setError("");
    try {
      const d = await teamPost<{ ruang?: string }>(body);
      onDone(leave ? null : d.ruang ?? null);
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal. Coba lagi."); setBusy(false); }
  }
  const list = (mode === "info" && !editable ? people.filter((p) => members.includes(p.id)) : others)
    .filter((p) => `${p.name} ${p.title}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(members.includes(b.id)) - Number(members.includes(a.id))); // anggota sekarang di atas

  return (
    <dialog ref={ref} className="tc-dialog" aria-labelledby="tc-dlg" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <form onSubmit={(e) => { e.preventDefault(); if (editable) void act({ act: "grup", ruang: room?.id, nama: name, anggota: [...picked] }); }}>
        <h2 id="tc-dlg">{mode === "baru" ? "Kirim pesan ke" : mode === "grup" ? "Grup baru" : "Anggota grup"}</h2>
        {mode === "grup" && (
          <div className="tc-tpl" aria-label="Isi cepat">
            {GROUP_TEMPLATES.map((t) => (
              <button key={t.name} type="button" className="btn btn-ghost btn-sm" onClick={() => { setName(t.name); setPicked(new Set(others.filter((p) => !t.roles || p.roles.some((r) => t.roles!.includes(r))).map((p) => p.id))); }}>{t.name}</button>
            ))}
          </div>
        )}
        {editable && <label className="tc-field">Nama grup<input type="text" value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} /></label>}
        <input type="search" placeholder="Cari nama atau jabatan" aria-label="Cari nama atau jabatan" value={q} onChange={(e) => setQ(e.target.value)} />
        <ul className="tc-people">
          {list.map((p) => (
            <li key={p.id}>
              {mode === "baru" ? <button type="button" disabled={busy} onClick={() => act({ act: "pribadi", id: p.id })}><b>{p.name}</b><small>{p.title}</small></button>
                : editable ? <label><input type="checkbox" checked={picked.has(p.id)} onChange={(e) => { const s = new Set(picked); if (e.target.checked) s.add(p.id); else s.delete(p.id); setPicked(s); }} /><span><b>{p.name}</b><small>{p.title}</small></span></label>
                : <span className="tc-person"><b>{p.name}</b><small>{p.title}</small></span>}
            </li>
          ))}
          {!list.length && <li className="tc-empty">Nama tidak ditemukan.</li>}
        </ul>
        {error && <p className="tc-note is-error" role="alert">{error}</p>}
        <div className="tc-dlg-foot">
          {mode === "info" && room && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => window.confirm("Keluar dari grup ini? Pesannya tidak bisa Anda buka lagi.") && act({ act: "keluar", ruang: room.id }, true)}>Keluar grup</button>}
          <span />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => ref.current?.close()}>Tutup</button>
          {editable && <button type="submit" className="btn btn-blue btn-sm" disabled={busy || !name.trim() || !picked.size}>{mode === "grup" ? "Buat grup" : "Simpan"} ({picked.size + 1} orang)</button>}
        </div>
      </form>
    </dialog>
  );
}
