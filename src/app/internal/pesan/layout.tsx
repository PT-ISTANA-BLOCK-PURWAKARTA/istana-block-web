import "./pesan.css";
import type { Metadata } from "next";
import Link from "next/link";
import { AppRefresh } from "@/components/panel/AppRefresh";
import { Icon } from "@/components/panel/Icon";
import { requireUser } from "@/lib/auth";
import { logout } from "../actions/auth";

export const metadata: Metadata = { title: "Pesan tim", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Pesan internal tim: halaman tingkat portal, terbuka untuk semua akun yang sudah masuk. */
export default async function PesanLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  return (
    <div className="admin portal-page tc-page">
      <header className="portal-bar hexpat">
        <Link href="/internal" className="portal-bar-back"><Icon name="back" size={18} /> Semua aplikasi</Link>
        <img src="/brand/logo-istana-block-putih.webp" alt="Istana Block Purwakarta" width={120} height={36} className="portal-bar-logo" />
        <div className="portal-bar-who">
          <AppRefresh />
          <span>{me.name}</span>
          <form action={logout}><button type="submit" className="portal-out"><Icon name="logout" size={16} /> Keluar</button></form>
        </div>
      </header>
      <main className="tc-main" id="konten">{children}</main>
    </div>
  );
}
