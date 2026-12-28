import type { Metadata } from "next";
import Link from "next/link";
import { AppRefresh } from "@/components/panel/AppRefresh";
import { Icon } from "@/components/panel/Icon";
import { requireUser } from "@/lib/auth";
import { logout } from "../actions/auth";

export const metadata: Metadata = { title: { default: "Email", template: "%s · Email Istana Block" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Email @istanablock.com: halaman tingkat portal (seperti Pengguna & peran), untuk akun yang diberi kotak surat. */
export default async function EmailLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  return (
    <div className="admin portal-page">
      <header className="portal-bar hexpat">
        <Link href="/internal" className="portal-bar-back"><Icon name="back" size={18} /> Semua aplikasi</Link>
        <img src="/brand/logo-istana-block-putih.webp" alt="Istana Block Purwakarta" width={120} height={36} className="portal-bar-logo" />
        <div className="portal-bar-who">
          <AppRefresh />
          <span>{me.name}</span>
          <form action={logout}><button type="submit" className="portal-out"><Icon name="logout" size={16} /> Keluar</button></form>
        </div>
      </header>
      <main className="portal-page-main mail" id="konten">{children}</main>
    </div>
  );
}
