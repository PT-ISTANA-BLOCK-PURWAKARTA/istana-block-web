import { Suspense } from "react";
import { logout } from "@/app/internal/actions/auth";
import type { CurrentUser } from "@/lib/auth";
import { defaultFavorites } from "@/lib/erp/opsFavorites";
import { can, canOpen, canWrite, moduleHome, MODULES, readOnlyIn, ROLE_SHORT } from "@/lib/roles";
import { OpsNav, type OpsItem } from "./OpsNav";
import type { ShellItem } from "./PanelNav";
import { ReadOnlyNotice } from "./ReadOnlyNotice";
import { SideScroll } from "./SideScroll";

/**
 * Kerangka Operasional, susunannya sama dengan app kirim (permintaan pemilik 30/12/2026) dengan warna biru Istana Block:
 * komputer = menu samping terang berkelompok; HP = bilah atas + 4 menu di bawah + layar Menu berisi ubin.
 * Aplikasi lain (Keuangan, Situs, Anak Perusahaan) tetap memakai PanelShell.
 */
export function OpsShell({ items, user, children }: { items: (ShellItem & { short?: string })[]; user: CurrentUser; children: React.ReactNode }) {
  const visible: OpsItem[] = items
    .filter((i) => !i.perm || (Array.isArray(i.perm) ? i.perm : [i.perm]).some((p) => can(user.roles, p)))
    .map(({ perm: _p, ...i }) => i);
  const apps = MODULES.filter((m) => m.key !== "operasional" && canOpen(user.roles, m.key)).map((m) => ({ href: moduleHome(user.roles, m.key), label: m.label }));
  return (
    <div className="admin panel-operasional ops-shell">
      <OpsNav
        items={visible}
        apps={apps}
        roles={user.roles}
        favorites={defaultFavorites(user.roles, visible)}
        user={{ id: user.id, name: user.name, role: user.roles.map((r) => ROLE_SHORT[r]).join(", ") || "Tanpa peran" }}
        logout={logout}
      />
      <main className="admin-main" id="konten">
        <div className="main-inner">
          <Suspense fallback={null}><ReadOnlyNotice readOnly={readOnlyIn(user.roles, "operasional")} appName="Operasional" except={canWrite(user.roles, "pesanan") ? "input orderan (PO) dan mengatur kalender" : ""} /></Suspense>
          {children}
        </div>
      </main>
      <SideScroll />
    </div>
  );
}
