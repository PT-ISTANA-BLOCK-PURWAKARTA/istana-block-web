"use client";

// Menu atas horizontal tema Istana Block untuk modul ber-tabel lebar (Keuangan & Anak Perusahaan):
// tombol kembali ke pemilihan aplikasi (/internal), brand, navigasi grup, switcher pindah modul, dan menu akun.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ModuleKey, Role } from "@/lib/roles";
import { TeamBadge } from "@/components/team/TeamBadge";
import { AppRefresh } from "./AppRefresh";
import { FeatureSearch } from "./FeatureSearch";
import { Icon, type IconName } from "./Icon";
import type { NavItem } from "./PanelNav";

type Mod = { key: string; href: string; label: string };

/** Halaman daftar → alamat transaksi baru untuk tombol "+". */
const FAB: Record<string, { href: string; label: string }> = {
  "/akuntansi/penjualan": { href: "/akuntansi/penjualan/baru", label: "Faktur Penjualan baru" },
  "/akuntansi/penerimaan": { href: "/akuntansi/penerimaan/baru", label: "Penerimaan baru" },
  "/akuntansi/pembelian": { href: "/akuntansi/pembelian/baru", label: "Faktur Pembelian baru" },
  "/akuntansi/pembayaran": { href: "/akuntansi/pembayaran/baru", label: "Pembayaran baru" },
  "/akuntansi/kas": { href: "/akuntansi/kas/baru?jenis=keluar", label: "Transaksi kas baru" },
  "/akuntansi/jurnal": { href: "/akuntansi/jurnal/baru", label: "Jurnal Umum baru" },
  "/akuntansi/kontak": { href: "/akuntansi/kontak/baru", label: "Nama Alamat baru" },
  "/akuntansi/barang": { href: "/akuntansi/barang/baru", label: "Produk baru" },
  "/akuntansi/akun": { href: "/akuntansi/akun/baru", label: "Rekening baru" },
};

const matches = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

export function TopNav({
  items,
  modules,
  current,
  user,
  homeHref,
  profileHref = "/akuntansi/profil",
  logout,
  tag = "Keuangan",
  roles,
}: {
  items: NavItem[];
  modules: Mod[];
  current: ModuleKey;
  user: { name: string; role: string };
  homeHref: string;
  profileHref?: string;
  logout: (fd: FormData) => void;
  tag?: string;
  roles: Role[];
}) {
  const path = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const [mobile, setMobile] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    setOpen(null);
    setMobile(false);
  }, [path]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const root = items[0]?.href;
  const best = items
    .flatMap((i) => [i.href, ...(i.also ?? [])].map((h) => ({ i, h })))
    .filter(({ h, i }) => (i.href === root && h === root && root.lastIndexOf("/") === 0 ? path === root : matches(path, h)))
    .sort((a, b) => b.h.length - a.h.length)[0]?.i;
  const loose = items.filter((i) => !i.group);
  const groups: { name: string; items: NavItem[] }[] = [];
  for (const i of items) {
    if (!i.group) continue;
    const g = groups.find((x) => x.name === i.group);
    if (g) g.items.push(i);
    else groups.push({ name: i.group, items: [i] });
  }
  const fab = Object.entries(FAB).find(([p]) => path === p)?.[1];
  const toggle = (name: string) => setOpen((o) => (o === name ? null : name));

  return (
    <>
      <header className="tn hexpat" ref={ref}>
        <div className="tn-bar">
          <Link href="/internal" className="tn-portal" title="Kembali ke pemilihan semua aplikasi" aria-label="Kembali ke pemilihan semua aplikasi">
            <Icon name="back" size={16} />
            <span>Aplikasi</span>
          </Link>
          <Link href={homeHref} className="tn-brand">
            <img src="/brand/lambang-istana-block-putih.webp" alt="" width={129} height={150} />
            <span>
              Istana Block <small>{tag}</small>
            </span>
          </Link>
          <button
            type="button"
            className="tn-burger"
            aria-expanded={mobile}
            aria-controls="tn-menu"
            onClick={() => setMobile((v) => !v)}
          >
            <Icon name={mobile ? "close" : "menu"} size={18} />
            <span>{mobile ? "Tutup" : best?.label ?? "Menu"}</span>
          </button>
          <nav id="tn-menu" className={`tn-menu${mobile ? " is-open" : ""}`} aria-label={`Menu ${tag.toLowerCase()}`}>
            {loose.map((i) => (
              <Link key={i.href} href={i.href} className="tn-top" aria-current={i === best ? "page" : undefined}>
                <Icon name={i.icon as IconName} size={16} /> {i.label}
              </Link>
            ))}
            {groups.map((g) => {
              const active = g.items.includes(best as NavItem);
              return (
                <Link
                  key={g.name}
                  href={g.items[0].href}
                  className={`tn-top${active ? " is-active" : ""}`}
                  aria-current={active ? "page" : undefined}
                >
                  {g.name}
                </Link>
              );
            })}
            <div className="tn-mobile-apps">
              <span className="tn-mobile-label">Pindah aplikasi</span>
              <div className="tn-mobile-pills">
                {modules.map((m) => (
                  <Link key={m.key} href={m.href} aria-current={m.key === current ? "page" : undefined}>
                    {m.label}
                  </Link>
                ))}
                <Link href="/internal">← Semua aplikasi</Link>
              </div>
            </div>
          </nav>
          <div className="tn-right">
            <FeatureSearch roles={roles} module={current} className="fs-top" />
            <TeamBadge className="fs-btn tb-top" />
            <AppRefresh />
            {modules.length > 1 && (
              <div className={`tn-group${open === "__app" ? " is-open" : ""}`}>
                <button
                  type="button"
                  className="tn-top tn-switch-btn"
                  aria-expanded={open === "__app"}
                  title="Pindah ke aplikasi lain"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle("__app");
                  }}
                >
                  <Icon name="globe" size={16} /> <span className="tn-hide-xs">Modul</span> <span className="tn-caret">▾</span>
                </button>
                <div className="tn-drop tn-drop-right" hidden={open !== "__app"}>
                  <div className="tn-drop-head">Pindah modul</div>
                  {modules.map((m) => (
                    <Link key={m.key} href={m.href} className="tn-item" aria-current={m.key === current ? "page" : undefined}>
                      {m.label}
                    </Link>
                  ))}
                  <div className="tn-drop-sep" />
                  <Link href="/internal" className="tn-item">
                    <Icon name="home" size={16} /> Semua aplikasi
                  </Link>
                </div>
              </div>
            )}
            <div className={`tn-group${open === "__me" ? " is-open" : ""}`}>
              <button
                type="button"
                className="tn-top tn-me"
                aria-expanded={open === "__me"}
                onClick={(e) => {
                  e.stopPropagation();
                  toggle("__me");
                }}
              >
                <span className="tn-avatar" aria-hidden="true">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="tn-hide-sm">{user.name.split(" ")[0]}</span> <span className="tn-caret">▾</span>
              </button>
              <div className="tn-drop tn-drop-right" hidden={open !== "__me"}>
                <div className="tn-who">
                  <b>{user.name}</b>
                  <span>{user.role}</span>
                </div>
                <Link href={profileHref} className="tn-item">
                  <Icon name="user" size={16} /> Akun saya
                </Link>
                <Link href="/internal" className="tn-item">
                  <Icon name="home" size={16} /> Semua aplikasi
                </Link>
                <form action={logout}>
                  <button type="submit" className="tn-item">
                    <Icon name="logout" size={16} /> Keluar
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </header>
      {fab && (
        <Link href={fab.href} className="tn-fab" aria-label={fab.label} title={fab.label}>
          +
        </Link>
      )}
    </>
  );
}
