"use client";
// Cetak lampiran PDF email (permintaan pemilik 14/12/2026). PDF diambil sebagai blob (origin sama, tanpa CSP sandbox)
// lalu dimuat di bingkai tersembunyi dan dialog cetak peramban dibuka. Bila peramban menolak (mis. HP), PDF dibuka
// di tab baru supaya bisa dicetak dari penampil PDF.
import { useState } from "react";

export function PrintPdfButton({ src, label = "🖨 Cetak" }: { src: string; label?: string }) {
  const [busy, setBusy] = useState(false);

  async function print() {
    setBusy(true);
    try {
      const res = await fetch(src, { credentials: "same-origin" });
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: "application/pdf" }));
      const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      if (mobile) {
        window.open(url, "_blank");
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        return;
      }
      const frame = document.createElement("iframe");
      frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
      frame.src = url;
      frame.onload = () => {
        try {
          frame.contentWindow?.focus();
          frame.contentWindow?.print();
        } catch {
          window.open(url, "_blank");
        }
        setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60_000);
      };
      document.body.appendChild(frame);
    } catch {
      window.open(src, "_blank");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={print} disabled={busy} title="Cetak PDF ini">
      {busy ? "Menyiapkan…" : label}
    </button>
  );
}
