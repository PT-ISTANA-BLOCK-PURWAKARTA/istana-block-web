"use client";

// Cetak setengah A4 (area cetak ±136 mm; bagian di bawah 148 mm tidak kena kertas): lembar yang isinya lebih panjang (mis. invoice banyak barang)
// diperkecil otomatis supaya satu lembar tetap utuh, tidak terpotong / terpecah ke halaman berikutnya (permintaan pemilik 08/12/2026).
import { useEffect } from "react";

const MM = 96 / 25.4;
const AVAIL_MM = 148 - 12 - 2; // tinggi A5 − jarak tepi 6 mm × 2 − cadangan

export function A5Fit({ selector = ".inv-page, .sj-page" }: { selector?: string }) {
  useEffect(() => {
    const fit = () => {
      document.querySelectorAll<HTMLElement>(selector).forEach((page) => {
        page.style.zoom = "";
        page.style.removeProperty("--z");
        page.style.minHeight = "auto";
        const cs = getComputedStyle(page);
        // Saat cetak padding lembar 0; di layar padding ikut terukur → dikurangi.
        const content = page.scrollHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        page.style.minHeight = "";
        const avail = AVAIL_MM * MM;
        if (content <= avail) return;
        const zoom = String(Math.max(0.35, avail / content));
        page.style.zoom = zoom;
        page.style.setProperty("--z", zoom); // jarak tepi & tinggi kertas tidak ikut mengecil
      });
    };
    fit();
    const t = setTimeout(fit, 400);
    window.addEventListener("beforeprint", fit);
    return () => { clearTimeout(t); window.removeEventListener("beforeprint", fit); };
  }, [selector]);
  return null;
}
