"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/panel/Icon";

let known = 0;
let checkedAt = 0;

/** Tautan Pesan tim + jumlah percakapan belum dibaca. Tidak mengecek berkala: hanya saat halaman dibuka/dilihat lagi (maks 1×/menit) dan saat notifikasi masuk. */
export function TeamBadge({ className = "" }: { className?: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    const check = async (force = false) => {
      if (document.visibilityState !== "visible") return;
      if (!force && Date.now() - checkedAt < 60_000) return setN(known);
      checkedAt = Date.now();
      try {
        const r = await fetch("/api/pesan?hitung=1");
        const d = (await r.json()) as { n?: number };
        known = d.n ?? 0;
        if (alive) setN(known);
      } catch { /* sinyal putus: biarkan angka lama */ }
    };
    const onPush = (e: MessageEvent) => { if (e.data?.type === "push" && String(e.data.tag ?? "").startsWith("pesan-")) void check(true); };
    const onSee = () => void check();
    void check();
    document.addEventListener("visibilitychange", onSee);
    navigator.serviceWorker?.addEventListener("message", onPush);
    return () => { alive = false; document.removeEventListener("visibilitychange", onSee); navigator.serviceWorker?.removeEventListener("message", onPush); };
  }, []);
  return (
    <Link href="/internal/pesan" prefetch={false} className={`tb-link ${className}`} title="Pesan tim">
      <Icon name="chat" size={17} /> <span className="tb-text">Pesan tim</span>
      {n > 0 && <b className="tb-n" aria-label={`${n} percakapan belum dibaca`}>{n > 99 ? "99+" : n}</b>}
    </Link>
  );
}
