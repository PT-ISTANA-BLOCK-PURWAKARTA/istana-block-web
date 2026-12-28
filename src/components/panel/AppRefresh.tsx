"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

const EVERY = 10 * 60_000; // cek berkala selama halaman terlihat
const MIN_GAP = 2 * 60_000; // jarak minimum saat halaman dibuka lagi

// Satu pengecek per halaman, walau tombolnya dipasang di beberapa tempat.
let first: string | null = null; // versi saat aplikasi ini dimuat
let stale = false;
let checkedAt = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const watchers = new Set<() => void>();

async function check(gap: number) {
  // Versi awal selalu dicatat, juga saat halaman dibuka di latar belakang; sesudahnya hanya dicek saat terlihat.
  if (stale || (first !== null && document.visibilityState !== "visible") || Date.now() - checkedAt < gap) return;
  checkedAt = Date.now();
  try {
    const { v } = (await (await fetch("/api/versi", { cache: "no-store" })).json()) as { v?: string };
    if (!v) return;
    first ??= v;
    if (v !== first) { stale = true; watchers.forEach((f) => f()); }
  } catch { /* sinyal putus: dicek lagi nanti */ }
}
const onSee = () => void check(MIN_GAP);

function subscribe(notify: () => void) {
  watchers.add(notify);
  if (watchers.size === 1) {
    void check(MIN_GAP);
    timer = setInterval(() => void check(MIN_GAP), EVERY);
    document.addEventListener("visibilitychange", onSee);
  }
  return () => {
    watchers.delete(notify);
    if (!watchers.size) { clearInterval(timer); document.removeEventListener("visibilitychange", onSee); }
  };
}

/** Tombol muat ulang (aplikasi terpasang tidak punya tombol browser) + pemberitahuan bila versi baru sudah tayang. */
export function AppRefresh({ className = "" }: { className?: string }) {
  const update = useSyncExternalStore(subscribe, () => stale, () => false);
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const reload = () => { setBusy(true); window.location.reload(); };
  // Tombol Kembali dapat memulihkan halaman lama: hentikan putaran ikon.
  useEffect(() => { const stop = () => setBusy(false); window.addEventListener("pageshow", stop); return () => window.removeEventListener("pageshow", stop); }, []);
  const label = update ? "Muat ulang untuk memakai versi baru" : "Muat ulang halaman";
  return (
    <>
      <button type="button" className={`ar-btn ${className}`} aria-label={label} title={label} aria-busy={busy} onClick={reload}>
        <Icon name="refresh" size={17} />{update && <i className="ar-dot" aria-hidden="true" />}
      </button>
      {update && !later && createPortal(
        <div className="ar-note" role="status">
          <p><b>Versi baru sudah tersedia.</b> Simpan dulu isian yang belum selesai, lalu muat ulang.</p>
          <div>
            <button type="button" className="btn btn-blue btn-sm" disabled={busy} onClick={reload}>{busy ? "Memuat…" : "Muat ulang"}</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLater(true)}>Nanti</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
