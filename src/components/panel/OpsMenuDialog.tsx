"use client";

// Layar "Menu" Operasional: pencarian fitur + semua menu sebagai ubin per kelompok (seperti app kirim). Layar penuh di HP, jendela di komputer.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { featuresFor, searchFeatures } from "@/lib/erp/featureSearch";
import { OPS_GROUPS } from "@/lib/erp/menus";
import { MAX_FAVORITES } from "@/lib/erp/opsFavorites";
import type { Role } from "@/lib/roles";
import { Icon } from "./Icon";
import { OpsBadge, type OpsItem, type OpsUser } from "./OpsNav";

export function OpsMenuDialog({ focusSearch, onClose, items, current, apps, roles, favorites, onFavorites, user, logout }: {
  focusSearch: boolean; onClose: () => void; items: OpsItem[]; current?: string; apps: { href: string; label: string }[]; roles: Role[];
  favorites: string[]; onFavorites: (next: string[]) => void; user: OpsUser; logout: () => Promise<void>;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const [full, setFull] = useState(false);
  const all = useMemo(() => featuresFor(roles), [roles]);
  const results = useMemo(() => (query.trim() ? searchFeatures(all, query, "operasional") : []), [all, query]);
  // Buka dari tombol Menu: jangan langsung memunculkan papan ketik HP.
  useEffect(() => { ref.current?.showModal(); (focusSearch ? input.current : ref.current)?.focus(); }, [focusSearch]);
  useEffect(() => { document.getElementById(`om-${index}`)?.scrollIntoView({ block: "nearest" }); }, [index]);

  const toggle = (href: string) => {
    if (favorites.includes(href)) { setFull(false); if (favorites.length > 1) onFavorites(favorites.filter((h) => h !== href)); return; }
    if (favorites.length >= MAX_FAVORITES) return setFull(true);
    onFavorites([...favorites, href]);
  };
  const sections = [
    { label: "Utama", items: items.filter((i) => !i.group && !i.bottom) },
    ...OPS_GROUPS.map((g) => ({ label: g.label, items: items.filter((i) => i.group === g.label) })),
    { label: "", items: items.filter((i) => i.bottom) },
  ].filter((s) => s.items.length);

  return createPortal(
    <dialog ref={ref} tabIndex={-1} className="om" aria-label="Menu dan pencarian fitur" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="om-top">
        <label className="om-input"><Icon name="search" size={18} />
          <input ref={input} type="text" role="combobox" aria-expanded={results.length > 0} aria-controls="om-list" aria-activedescendant={results.length ? `om-${index}` : undefined}
            aria-label="Cari fitur" placeholder="Cari: surat jalan, opname, sopir" autoComplete="off" enterKeyHint="go" value={query}
            onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
            onKeyDown={(e) => {
              if ((e.key === "ArrowDown" || e.key === "ArrowUp") && results.length) { e.preventDefault(); setIndex((i) => (i + (e.key === "ArrowDown" ? 1 : results.length - 1)) % results.length); }
              else if (e.key === "Enter" && results[index]) { e.preventDefault(); router.push(results[index].href); onClose(); }
            }} />
        </label>
        <button type="button" className="on-icon" onClick={onClose} aria-label="Tutup menu"><Icon name="close" size={20} /></button>
      </div>
      <div className="om-body" ref={body}>
        {query.trim() ? (
          results.length ? (
            <div id="om-list" role="listbox" aria-label="Hasil" className="om-list">
              {results.map((f, i) => (
                <Link key={f.href} id={`om-${i}`} href={f.href} prefetch={false} role="option" aria-selected={i === index} tabIndex={-1} onMouseMove={() => setIndex(i)} onClick={onClose}>
                  <Icon name={f.icon} size={19} /><span><b>{f.label}</b><small>{f.app}{f.group && f.group !== f.label ? ` · ${f.group}` : ""}</small></span>
                </Link>
              ))}
            </div>
          ) : <p className="om-empty">Tidak ada fitur &quot;{query.trim()}&quot; yang bisa dibuka akun ini. Coba kata lain, mis. &quot;stok&quot; atau &quot;mobil&quot;.</p>
        ) : (
          <>
            {editing && <div className="om-edit"><p role="status">{full ? `Sudah ${MAX_FAVORITES} menu. Lepas salah satu dulu.` : `Pilih ${MAX_FAVORITES} menu untuk bilah bawah (${favorites.length}/${MAX_FAVORITES})`}</p><button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing(false)}>Selesai</button></div>}
            {sections.map((s) => (
              <section key={s.label || "bawah"} aria-label={s.label || "Form ISO"}>
                {s.label && <h2>{s.label}</h2>}
                <div className={`om-grid${s.label ? "" : " is-wide"}`}>
                  {s.items.map((i) => {
                    const starred = favorites.includes(i.href);
                    const inner = <><Icon name={i.icon} size={20} /><span className="om-s">{i.short ?? i.label}</span><span className="om-l">{i.label}</span>{editing ? <i className={`om-star${starred ? " is-on" : ""}`} aria-hidden="true"><Icon name="star" size={17} /></i> : <OpsBadge value={i.badge} />}</>;
                    return editing
                      ? <button key={i.href} type="button" className="om-tile" aria-label={i.label} aria-pressed={starred} onClick={() => toggle(i.href)}>{inner}</button>
                      : <Link key={i.href} href={i.href} className="om-tile" aria-label={i.label} aria-current={i.href === current ? "page" : undefined} onClick={onClose}>{inner}</Link>;
                  })}
                </div>
              </section>
            ))}
            <section className="om-account" aria-label="Akun">
              <h2>{user.name} · {user.role}</h2>
              <div className="om-rows">
                <button type="button" onClick={() => { setEditing(true); setFull(false); body.current?.scrollTo({ top: 0 }); }}><Icon name="star" size={19} /> Atur menu bawah</button>
                <Link href="/internal/pesan" prefetch={false}><Icon name="chat" size={19} /> Pesan tim</Link>
                <Link href="/internal"><Icon name="home" size={19} /> Semua aplikasi</Link>
                {apps.map((a) => <Link key={a.href} href={a.href}><Icon name="external" size={19} /> Buka {a.label}</Link>)}
                <form action={logout}><button type="submit" className="is-danger"><Icon name="logout" size={19} /> Keluar</button></form>
              </div>
            </section>
          </>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
