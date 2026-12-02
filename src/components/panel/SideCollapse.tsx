"use client";

import { useEffect, useState } from "react";
import { Icon } from "./Icon";

const KEY = "ib-side-collapsed";

/** Tombol ciutkan / perluas sidebar desktop (>900px) agar laporan lebar (12 bulan, buku besar) leluasa. */
export function SideCollapse() {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY) === "1";
      setCollapsed(saved);
      document.querySelector(".admin")?.classList.toggle("is-collapsed", saved);
    } catch {
      // abaikan mode privat
    }
  }, []);

  const toggle = () => {
    setCollapsed((prev) => {
      const next = !prev;
      document.querySelector(".admin")?.classList.toggle("is-collapsed", next);
      try {
        localStorage.setItem(KEY, next ? "1" : "0");
      } catch {
        // abaikan mode privat
      }
      return next;
    });
  };

  return (
    <button
      type="button"
      className="side-collapse-btn"
      onClick={toggle}
      aria-pressed={collapsed}
      aria-label={collapsed ? "Perluas menu samping" : "Ciutkan menu samping"}
      title={collapsed ? "Perluas menu samping" : "Ciutkan menu samping (layar penuh untuk laporan lebar)"}
    >
      <Icon name={collapsed ? "chevron" : "back"} size={15} />
    </button>
  );
}
