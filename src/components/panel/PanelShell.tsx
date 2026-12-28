import Link from "next/link";
import { logout } from "@/app/internal/actions/auth";
import type { CurrentUser } from "@/lib/auth";
import { Suspense } from "react";
import { can, canOpen, canWrite, moduleHome, MODULES, readOnlyIn, ROLE_SHORT, type ModuleKey } from "@/lib/roles";
import { ReadOnlyNotice } from "./ReadOnlyNotice";
import { TeamBadge } from "@/components/team/TeamBadge";
import { AppRefresh } from "./AppRefresh";
import { SideScroll } from "./SideScroll";
import { FeatureSearch } from "./FeatureSearch";
import { Icon } from "./Icon";
import { PanelNav, type ShellItem } from "./PanelNav";
import { SideCollapse } from "./SideCollapse";
import { TopNav } from "./TopNav";

const PROFILE_HREF: Partial<Record<ModuleKey, string>> = {
  keuangan: "/akuntansi/profil",
  anak: "/anak-usaha/profil",
  operasional: "/operasional/profil",
  web: "/situs/akun",
  sopir: "/sopir/akun",
};

/** Kerangka panel (sidebar atau topbar + konten) yang dipakai /situs, /akuntansi, /operasional, dan /anak-usaha. */
export function PanelShell({
  module,
  tag,
  items,
  user,
  children,
  layout = "side",
}: {
  module: ModuleKey;
  tag: string;
  items: ShellItem[];
  user: CurrentUser;
  children: React.ReactNode;
  layout?: "side" | "top";
}) {
  const mods = MODULES.filter((m) => canOpen(user.roles, m.key) || m.key === module);
  // Menu yang tidak boleh dipakai akun ini tidak ditampilkan sama sekali.
  const visible = items
    .filter((i) => !i.perm || (Array.isArray(i.perm) ? i.perm : [i.perm]).some((p) => can(user.roles, p)))
    .map(({ perm: _p, ...i }) => i);
  if (layout === "top") {
    return (
      <div className={`admin admin-top panel-${module}`}>
        <TopNav
          items={visible}
          modules={mods.map((m) => ({ key: m.key, href: moduleHome(user.roles, m.key), label: m.label }))}
          current={module}
          user={{ name: user.name, role: user.roles.map((r) => ROLE_SHORT[r]).join(", ") || "Tanpa peran" }}
          homeHref={moduleHome(user.roles, module)}
          profileHref={PROFILE_HREF[module] ?? "/internal"}
          logout={logout}
          roles={user.roles}
          tag={tag}
        />
        <main className="admin-main" id="konten">
          <div className="main-inner"><Suspense fallback={null}><ReadOnlyNotice readOnly={readOnlyIn(user.roles, module)} appName={tag} except={module === "keuangan" && canWrite(user.roles, "penawaran") ? "surat penawaran" : module === "operasional" && canWrite(user.roles, "pesanan") ? "input orderan (PO)" : ""} /></Suspense>{children}</div>
        </main>
      <SideScroll />
      </div>
    );
  }
  return (
    <div className={`admin panel-${module}`}>
      <aside className="admin-side hexpat">
        <div className="side-top">
          <div className="side-brand-row">
            <div className="side-brand-head">
              <Link href={moduleHome(user.roles, module)} className="brand">
                <img src="/brand/lambang-istana-block-putih.webp" alt="" width={129} height={150} />
                <span>Istana Block</span>
              </Link>
              <SideCollapse />
            </div>
            <Link href="/internal" className="side-portal-back" aria-label="Semua aplikasi" title="Kembali ke pemilihan semua aplikasi">
              <Icon name="back" size={14} />
              <span>Semua aplikasi</span>
            </Link>
            <FeatureSearch roles={user.roles} module={module} className="fs-side" />
            <div className="ar-tools">
              <TeamBadge className="fs-btn fs-side" />
              <AppRefresh />
            </div>
          </div>
          {mods.length > 1 ? (
            <nav aria-label="Pilih modul" className="module-switch">
              {mods.map((m) => (
                <Link key={m.key} href={moduleHome(user.roles, m.key)} aria-current={m.key === module ? "page" : undefined}>
                  {m.label}
                </Link>
              ))}
            </nav>
          ) : (
            <span className="admin-tag">{tag}</span>
          )}
        </div>
        <PanelNav
          items={visible}
          label={`Menu ${tag.toLowerCase()}`}
          footer={
            <div className="who">
              <div className="who-name">
                <b>{user.name}</b>
                <span>{user.roles.map((r) => ROLE_SHORT[r]).join(", ") || "Tanpa peran"}</span>
              </div>
              <div className="who-actions">
                <Link href="/internal" className="who-link">
                  <Icon name="home" size={16} /> Semua aplikasi
                </Link>
                {module === "web" && (
                  <Link href="/" target="_blank" className="who-link">
                    <Icon name="external" size={16} /> Lihat situs
                  </Link>
                )}
                <form action={logout}>
                  <button type="submit" className="who-link">
                    <Icon name="logout" size={16} /> Keluar
                  </button>
                </form>
              </div>
            </div>
          }
        />
      </aside>
      <main className="admin-main" id="konten">
        <div className="main-inner"><Suspense fallback={null}><ReadOnlyNotice readOnly={readOnlyIn(user.roles, module)} appName={tag} except={module === "keuangan" && canWrite(user.roles, "penawaran") ? "surat penawaran" : module === "operasional" && canWrite(user.roles, "pesanan") ? "input orderan (PO)" : ""} /></Suspense>{children}</div>
      </main>
      <SideScroll />
    </div>
  );
}
