import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/internal/actions/auth";
import { AppRefresh } from "@/components/panel/AppRefresh";
import { Icon } from "@/components/panel/Icon";
import InstallApp from "@/components/pwa/InstallApp";
import { TeamBadge } from "@/components/team/TeamBadge";
import { requireModule } from "@/lib/auth";
import { can } from "@/lib/roles";

export const metadata: Metadata = { title: { default: "Sopir · Tugas antar", template: "%s · Sopir" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Tampilan ponsel untuk sopir: tanpa sidebar, tombol besar. */
export default async function DriverLayout({ children }: { children: React.ReactNode }) {
  const me = await requireModule("sopir");
  return (
    <div className="admin driver">
      <header className="driver-bar hexpat">
        <Link href="/sopir" className="driver-brand">
          <img src="/brand/logo-istana-block-putih.webp" alt="Istana Block" width={112} height={34} />
        </Link>
        <nav className="driver-nav" aria-label="Menu sopir">
          <Link href="/internal" title="Kembali ke semua aplikasi"><Icon name="back" size={16} /> <span>Aplikasi</span></Link>
          {can(me.roles, "lihat_ops") && <Link href="/operasional"><Icon name="home" size={18} /> <span>Operasional</span></Link>}
          <TeamBadge />
          <AppRefresh />
          <Link href="/sopir/akun"><Icon name="user" size={18} /> <span>{me.name.split(" ")[0]}</span></Link>
          <form action={logout}><button type="submit"><Icon name="logout" size={18} /> Keluar</button></form>
        </nav>
      </header>
      <main className="driver-main" id="konten">
        <InstallApp scope="/sopir" label="Pasang aplikasi Sopir" compact />
        {children}
      </main>
    </div>
  );
}
