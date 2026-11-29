"use client";
// Input tanggal untuk filter: kotak menampilkan DD/MM/YYYY (bukan format bawaan browser), pemilih tanggal bawaan perangkat
// tetap dipakai (input date asli transparan di atasnya), jadi nilai yang dikirim tetap ISO (yyyy-mm-dd).
import { useState } from "react";

const dmy = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : "");

export function TanggalInput({ name, defaultValue = "", label, placeholder = "DD/MM/YYYY" }: { name: string; defaultValue?: string; label: string; placeholder?: string }) {
  const [v, setV] = useState(defaultValue);
  return (
    <span className="tgl-input">
      <span className={v ? "tgl-text" : "tgl-text is-empty"} aria-hidden="true">{dmy(v) || placeholder}</span>
      <svg className="tgl-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
      <input
        type="date"
        name={name}
        value={v}
        aria-label={label}
        onChange={(e) => setV(e.target.value)}
        onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* browser lama */ } }}
      />
      {v && <button type="button" className="tgl-clear" aria-label={`Hapus ${label.toLowerCase()}`} onClick={() => setV("")}>×</button>}
    </span>
  );
}
