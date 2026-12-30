"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { TeamBadge } from "@/components/team/TeamBadge";
import { OPS_GROUPS } from "@/lib/erp/menus";
import { validFavorites } from "@/lib/erp/opsFavorites";
import type { Role } from "@/lib/roles";
import { activeItem } from "./activeItem";
import { AppRefresh } from "./AppRefresh";
import { Icon } from "./Icon";
import type { NavItem } from "./PanelNav";

export type OpsItem = NavItem & { short?: string };
export type OpsUser = { id: number; name: string; role: string };
type Badge = number | string | undefined;

// Layar menu + pencarian baru diunduh saat pertama dibuka, supaya halaman lain tetap ringan.
const Dialog = dynamic(() => import("./OpsMenuDialog").then((m) => m.OpsMenuDialog), { ssr: false });

const COLLAPSED = "ib-side-collapsed";

export function OpsBadge({ value }: { value: Badge }) {
  return value ? <span className={`nav-badge${value === "!" ? " is-alert" : ""}`}>{value}</span> : null;
}
/** Jumlah angka beberapa menu; "!" menang atas angka. */
const sum = (list: OpsItem[]): Badge => (list.some((i) => i.badge === "!") ? "!" : list.reduce((n, i) => n + (Number(i.badge) || 0), 0) || undefined);

export function OpsNav({ items, apps, roles, favorites, user, logout }: { items: OpsItem[]; apps: { href: string; label: string }[]; roles: Role[]; favorites: string[]; user: OpsUser; logout: () => Promise<void> }) {
  const path = usePathname();
  const current = activeItem(items, path);
  const [menu, setMenu] = useState<"cari" | "menu" | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  // Satu kelompok terbuka dalam satu waktu, supaya menu samping tidak perlu digulir; kelompok halaman aktif ikut terbuka.
  const [open, setOpen] = useState<string | null>(current?.group ?? null);
  useEffect(() => { if (current?.group) setOpen(current.group); }, [current?.group]);
  useEffect(() => { setMenu(null); }, [path]);
  useEffect(() => { try { setCollapsed(localStorage.getItem(COLLAPSED) === "1"); } catch { /* mode privat */ } }, []);
  const collapse = (next: boolean) => { setCollapsed(next); try { localStorage.setItem(COLLAPSED, next ? "1" : "0"); } catch { /* mode privat */ } };
  useEffect(() => { document.querySelector(".ops-shell")?.classList.toggle("is-mini", collapsed); }, [collapsed]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); setMenu((v) => (v ? null : "cari")); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const store = `ib-ops-bawah-${user.id}`;
  const [saved, setSaved] = useState<string[] | null>(null);
  useEffect(() => { try { setSaved(validFavorites(JSON.parse(localStorage.getItem(store) || "null"), items)); } catch { setSaved(null); } }, [store]); // eslint-disable-line react-hooks/exhaustive-deps
  const favs = saved ?? favorites;
  const saveFavs = (next: string[]) => { setSaved(next); try { localStorage.setItem(store, JSON.stringify(next)); } catch { /* mode privat */ } };
  const bottom = favs.flatMap((h) => items.find((i) => i.href === h) ?? []);

  const link = (i: OpsItem) => (
    <Link key={i.href} href={i.href} className="on-item" title={i.label} aria-current={i === current ? "page" : undefined}>
      <Icon name={i.icon} size={17} /><span>{i.label}</span><OpsBadge value={i.badge} />
    </Link>
  );

  return (
    <>
      <aside className="on-side">
        <div className="on-head">
          <button type="button" className="on-icon on-toggle" onClick={() => collapse(!collapsed)} aria-pressed={collapsed} aria-label={collapsed ? "Perluas menu samping" : "Ciutkan menu samping"} title={collapsed ? "Perluas menu samping" : "Ciutkan menu samping"}><Icon name="panel" size={18} /></button>
          <span className="on-brand">Istana Block</span>
          <span className="on-title">{current?.label ?? "Operasional"}</span>
          <TeamBadge className="on-icon on-team" />
          <AppRefresh className="on-icon" />
          <button type="button" className="on-find" onClick={() => setMenu("cari")} aria-haspopup="dialog"><Icon name="search" size={17} /> Cari</button>
        </div>
        <nav className="on-nav" aria-label="Menu operasional">
          <button type="button" className="on-search" onClick={() => setMenu("cari")} aria-haspopup="dialog" title="Cari fitur (Ctrl+K)"><Icon name="search" size={16} /><span>Cari fitur…</span><kbd aria-hidden="true">Ctrl K</kbd></button>
          {items.filter((i) => !i.group && !i.bottom).map(link)}
          {OPS_GROUPS.map((g) => {
            const list = items.filter((i) => i.group === g.label);
            if (list.length < 2) return list.map(link); // satu menu saja: tampil langsung tanpa kelompok
            const isOpen = open === g.label && !collapsed;
            const id = `on-${g.label.replace(/\W+/g, "-")}`;
            return (
              <div key={g.label}>
                <button type="button" className={`on-item on-group${current?.group === g.label ? " has-active" : ""}`} title={g.label} aria-expanded={isOpen} aria-controls={id}
                  onClick={() => { if (collapsed) { collapse(false); setOpen(g.label); } else setOpen(isOpen ? null : g.label); }}>
                  <Icon name={g.icon} size={17} /><span>{g.label}</span>{!isOpen && <OpsBadge value={sum(list)} />}<i className="on-caret" aria-hidden="true"><Icon name="chevron" size={15} /></i>
                </button>
                <div id={id} className="on-sub" hidden={!isOpen}>{list.map(link)}</div>
              </div>
            );
          })}
          {items.filter((i) => i.bottom).map(link)}
        </nav>
        <div className="on-foot">
          <nav className="on-apps" aria-label="Pindah aplikasi">
            <Link href="/internal">Semua aplikasi</Link>
            {apps.map((a) => <Link key={a.href} href={a.href}>{a.label}</Link>)}
          </nav>
          <div className="on-user">
            <span className="on-avatar" aria-hidden="true">{user.name.charAt(0).toUpperCase()}</span>
            <span className="on-who"><b>{user.name}</b><small>{user.role}</small></span>
            <form action={logout}><button type="submit" className="on-icon" aria-label="Keluar" title="Keluar"><Icon name="logout" size={17} /></button></form>
          </div>
        </div>
      </aside>
      <nav className="on-bottom" aria-label="Menu utama">
        {bottom.map((i) => (
          <Link key={i.href} href={i.href} aria-current={i === current ? "page" : undefined}><Icon name={i.icon} size={21} /><span>{i.short ?? i.label}</span><OpsBadge value={i.badge} /></Link>
        ))}
        <button type="button" className={current && !bottom.includes(current) ? "is-on" : undefined} aria-haspopup="dialog" onClick={() => setMenu("menu")}><Icon name="menu" size={21} /><span>Menu</span><OpsBadge value={sum(items.filter((i) => !bottom.includes(i)))} /></button>
      </nav>
      {menu && <Dialog focusSearch={menu === "cari"} onClose={() => setMenu(null)} items={items} current={current?.href} apps={apps} roles={roles} favorites={favs} onFavorites={saveFavs} user={user} logout={logout} />}
    </>
  );
}
