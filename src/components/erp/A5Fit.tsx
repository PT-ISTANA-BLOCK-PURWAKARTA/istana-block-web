"use client";

// Cetak setengah A4 (A5 landscape, area cetak ±136 mm): lembar yang isinya lebih panjang (mis. invoice banyak barang)
// diperkecil otomatis supaya satu lembar tetap utuh, tidak terpotong / terpecah ke halaman berikutnya (permintaan pemilik 08/12/2026).
import { useEffect } from "react";

const MM = 96 / 25.4;
const AVAIL_MM = 148 - 12 - 2; // tinggi A5 − margin @page 6 mm × 2 − cadangan

export function A5Fit({ selector = ".inv-page" }: { selector?: string }) {
  useEffect(() => {
    const fit = () => {
      document.querySelectorAll<HTMLElement>(selector).forEach((page) => {
        page.style.zoom = "";
        page.style.minHeight = "auto";
        const cs = getComputedStyle(page);
        // Saat cetak padding lembar 0; di layar padding ikut terukur → dikurangi.
        const content = page.scrollHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        page.style.minHeight = "";
        const avail = AVAIL_MM * MM;
        if (content > avail) page.style.zoom = String(Math.max(0.5, avail / content));
      });
    };
    fit();
    const t = setTimeout(fit, 400);
    window.addEventListener("beforeprint", fit);
    return () => { clearTimeout(t); window.removeEventListener("beforeprint", fit); };
  }, [selector]);
  return null;
}
