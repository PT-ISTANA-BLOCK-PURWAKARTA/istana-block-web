"use client";

import { useEffect, useState } from "react";

type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/**
 * Tombol "Pasang aplikasi" (desktop & HP). Kecil dan tanpa pustaka: mendaftarkan service worker minimal, menangkap
 * `beforeinstallprompt` (Chrome / Edge / Android), dan di iPhone/iPad menampilkan cara "Tambah ke Layar Utama".
 */
export default function InstallApp({ scope, label = "Pasang aplikasi", compact = false }: { scope: string; label?: string; compact?: boolean }) {
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [ios, setIos] = useState(false);
  const [done, setDone] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) { setDone(true); return; }
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw-app.js", { scope }).catch(() => {});
    setIos(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as Prompt); };
    const onInstalled = () => { setDone(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, [scope]);

  if (done || (!prompt && !ios)) return null;
  const btn: React.CSSProperties = { background: "#fff", color: "#0E2A6B", border: 0, borderRadius: 999, padding: compact ? "8px 14px" : "12px 20px", fontWeight: 700, fontSize: compact ? 14 : 16, cursor: "pointer", minHeight: 44 };
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, margin: compact ? "8px 0" : "16px 0" }}>
      <button type="button" style={btn} onClick={async () => { if (prompt) { await prompt.prompt(); await prompt.userChoice; setPrompt(null); } else setHelp((v) => !v); }}>⬇ {label}</button>
      {help && <span style={{ fontSize: 14, lineHeight: 1.4 }}>Di Safari: ketuk tombol <b>Bagikan</b> (kotak berpanah) lalu pilih <b>Tambah ke Layar Utama</b>.</span>}
    </div>
  );
}
