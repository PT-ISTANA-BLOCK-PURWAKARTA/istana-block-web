"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { contactKind, sourceOf, type HitKind } from "@/lib/siteStats";

const wibDay = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

function send(kinds: HitKind[], path: string) {
  let source = "Langsung";
  try {
    source = sessionStorage.getItem("ib_asal") ?? sourceOf(document.referrer, location.search, location.hostname);
    sessionStorage.setItem("ib_asal", source);
  } catch { /* mode privat */ }
  const body = JSON.stringify({ k: kinds, p: path, s: source });
  // sendBeacon tetap terkirim walau halaman langsung berpindah ke WhatsApp.
  if (!navigator.sendBeacon?.("/api/kunjungan", body)) void fetch("/api/kunjungan", { method: "POST", body, keepalive: true }).catch(() => {});
}

/** Penghitung kunjungan & klik kontak. Tanpa cookie & tanpa ID: di perangkat hanya disimpan tanggal kunjungan terakhir. */
export function VisitCounter() {
  const path = usePathname();
  useEffect(() => {
    if (navigator.webdriver) return;
    // Ditunda sebentar: tidak berebut dengan pemuatan halaman, dan sekali lewat tidak dihitung.
    const id = setTimeout(() => {
      const kinds: HitKind[] = ["lihat"];
      try {
        const last = localStorage.getItem("ib_kunjungan");
        const day = wibDay();
        if (last !== day) {
          kinds.push("pengunjung");
          if (last) kinds.push("kembali");
          localStorage.setItem("ib_kunjungan", day);
        }
      } catch { /* mode privat: dihitung sebagai halaman dibuka saja */ }
      send(kinds, path);
    }, 800);
    return () => clearTimeout(id);
  }, [path]);

  useEffect(() => {
    if (navigator.webdriver) return;
    let last = "";
    let at = 0;
    const click = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      const kind = a && contactKind(a.getAttribute("href") ?? "");
      if (!kind || (kind === last && Date.now() - at < 5000)) return; // klik dobel
      last = kind;
      at = Date.now();
      send([kind], location.pathname);
    };
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, []);
  return null;
}
