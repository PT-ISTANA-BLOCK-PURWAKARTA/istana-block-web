"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";

/** Area lebar di panel yang bisa digeser ke samping. */
const AREAS = '.admin-table, .bg-wrap, .zf-body, .lr-wide, .zk-grid, .zd-table, .zp-table, .ub-scroll, .trend-wrap, .mail-sheet-scroll, div[style*="overflow-x"]';
type Bar = { left: number; width: number; at: number; view: number; full: number };

/**
 * Kontrol geser samping yang menempel di bawah layar selama tabel lebar sedang dibaca dan batang gesernya sendiri
 * belum terlihat, jadi tidak perlu turun ke dasar tabel dulu. Satu untuk semua halaman panel (dipasang di PanelShell).
 */
export function SideScroll() {
  const [bar, setBar] = useState<Bar | null>(null);
  const area = useRef<HTMLElement | null>(null);
  const grab = useRef<number | null>(null); // jarak pegangan dari tepi kiri batang

  useEffect(() => {
    const root = document.getElementById("konten");
    if (!root) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const vh = window.innerHeight;
      let best: HTMLElement | null = null, most = 0;
      for (const el of root.querySelectorAll<HTMLElement>(AREAS)) {
        if (el.scrollWidth - el.clientWidth < 8) continue;
        const r = el.getBoundingClientRect();
        const seen = vh - Math.max(r.top, 0);
        if (r.bottom > vh + 2 && seen > 120 && seen >= most) { best = el; most = seen; }
      }
      area.current = best;
      if (!best) return setBar(null);
      const r = best.getBoundingClientRect();
      const next = { left: Math.max(r.left, 0), width: Math.min(r.width, window.innerWidth - Math.max(r.left, 0)), at: best.scrollLeft, view: best.clientWidth, full: best.scrollWidth };
      setBar((old) => (old && (Object.keys(next) as (keyof Bar)[]).every((k) => Math.abs(old[k] - next[k]) < 1) ? old : next));
    };
    const ask = () => { frame ||= requestAnimationFrame(measure); };
    ask();
    // capture: geseran di dalam tabel ikut terdengar.
    document.addEventListener("scroll", ask, { capture: true, passive: true });
    window.addEventListener("resize", ask);
    const size = new ResizeObserver(ask);
    size.observe(root);
    const dom = new MutationObserver(ask);
    dom.observe(root, { childList: true, subtree: true });
    return () => { cancelAnimationFrame(frame); document.removeEventListener("scroll", ask, { capture: true }); window.removeEventListener("resize", ask); size.disconnect(); dom.disconnect(); };
  }, []);

  if (!bar) return null;
  const max = bar.full - bar.view;
  const size = Math.max(12, (bar.view / bar.full) * 100); // % lebar jalur
  const pos = Math.min(1, Math.max(0, bar.at / max)) * (100 - size);
  const step = (dir: number) => area.current?.scrollBy({ left: dir * bar.view * 0.7, behavior: "smooth" });
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (grab.current === null || !area.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    area.current.scrollLeft = ((e.clientX - r.left - grab.current) / (r.width * (1 - size / 100))) * max;
  };
  return (
    <div className="ss-bar no-print" style={{ left: bar.left, width: bar.width }} role="group" aria-label="Geser tabel ke samping">
      <button type="button" aria-label="Geser ke kiri" disabled={bar.at < 2} onClick={() => step(-1)}><Icon name="back" size={18} /></button>
      <div
        className="ss-track" aria-hidden="true"
        onPointerDown={(e) => {
          if (e.button) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, w = (r.width * size) / 100, start = (r.width * pos) / 100;
          grab.current = x >= start && x <= start + w ? x - start : w / 2; // tekan di luar batang = lompat ke sana
          drag(e);
        }}
        onPointerMove={drag} onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}
      >
        <span style={{ left: `${pos}%`, width: `${size}%` }} />
      </div>
      <button type="button" className="is-next" aria-label="Geser ke kanan" disabled={bar.at > max - 2} onClick={() => step(1)}><Icon name="back" size={18} /></button>
    </div>
  );
}
