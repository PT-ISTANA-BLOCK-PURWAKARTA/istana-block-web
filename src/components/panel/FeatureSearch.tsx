"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { ModuleKey, Role } from "@/lib/roles";
import { Icon } from "./Icon";

// Daftar fitur & kotak cari baru diunduh saat pertama dibuka, supaya halaman lain tetap ringan.
const Dialog = dynamic(() => import("./FeatureSearchDialog").then((m) => m.FeatureSearchDialog), { ssr: false });

/** Tombol "Cari fitur" di menu semua aplikasi panel. Pintasan: Ctrl+K. */
export function FeatureSearch({ roles, module, className }: { roles: Role[]; module: ModuleKey; className: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((v) => !v); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <>
      <button type="button" className={`fs-btn ${className}`} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Cari fitur" title="Cari fitur (Ctrl+K)">
        <Icon name="search" size={16} />
        <span>Cari fitur</span>
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>
      {open && <Dialog roles={roles} module={module} onClose={() => setOpen(false)} />}
    </>
  );
}
