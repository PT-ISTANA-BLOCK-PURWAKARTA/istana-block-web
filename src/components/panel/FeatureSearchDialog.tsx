"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { featuresFor, searchFeatures } from "@/lib/erp/featureSearch";
import type { ModuleKey, Role } from "@/lib/roles";
import { Icon } from "./Icon";

export function FeatureSearchDialog({ roles, module, onClose }: { roles: Role[]; module: ModuleKey; onClose: () => void }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const all = useMemo(() => featuresFor(roles), [roles]);
  const results = useMemo(() => searchFeatures(all, query, module), [all, query, module]);

  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => { document.getElementById(`fs-${index}`)?.scrollIntoView({ block: "nearest" }); }, [index]);

  return createPortal(
    <dialog ref={ref} className="fs-dialog" aria-label="Cari fitur" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="fs-input">
        <Icon name="search" size={18} />
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls="fs-list"
          aria-activedescendant={results.length ? `fs-${index}` : undefined}
          aria-label="Cari fitur"
          placeholder="Contoh: surat jalan, opname, kas keluar"
          autoComplete="off"
          enterKeyHint="go"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              if (results.length) setIndex((i) => (i + (e.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
            } else if (e.key === "Enter" && results[index]) {
              e.preventDefault();
              router.push(results[index].href);
              onClose();
            }
          }}
        />
        <button type="button" onClick={onClose}>Tutup</button>
      </div>
      {results.length > 0 ? (
        <div id="fs-list" role="listbox" aria-label="Hasil" className="fs-list">
          {results.map((f, i) => (
            <Link key={f.href} id={`fs-${i}`} href={f.href} prefetch={false} role="option" aria-selected={i === index} tabIndex={-1} onMouseMove={() => setIndex(i)} onClick={onClose}>
              <Icon name={f.icon} size={18} />
              <span><b>{f.label}</b><small>{f.app}{f.group && f.group !== f.label ? ` · ${f.group}` : ""}</small></span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="fs-empty">{query.trim() ? `Tidak ada fitur "${query.trim()}" yang bisa dibuka akun ini. Coba kata lain.` : "Ketik nama fitur untuk langsung membukanya. Untuk mencari data (nomor PO, nama pelanggan), pakai kolom cari di halamannya."}</p>
      )}
    </dialog>,
    document.body,
  );
}
