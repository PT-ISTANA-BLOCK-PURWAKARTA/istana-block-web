import { PasswordInput } from "@/components/ui/PasswordInput";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { Icon } from "@/components/panel/Icon";
import { requireUser } from "@/lib/auth";
import { homeFor } from "@/lib/roles";
import { setNewPassword } from "../actions/users";
import { logout } from "../actions/auth";

export const metadata: Metadata = { title: "Buat password baru", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Wajib setelah masuk dengan password sementara (akun baru atau password diatur ulang pemilik). */
export default async function GantiPassword({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const me = await requireUser("/internal", { allowTempPassword: true });
  if (!me.mustChangePassword) redirect(homeFor(me.allRoles) ?? "/internal");
  const { next } = await searchParams;
  return (
    <main className="portal hexpat">
      <header className="portal-top">
        <Link href="/" className="portal-logo">
          <img src="/brand/logo-istana-block-putih.webp" alt="Istana Block Purwakarta" width={160} height={48} />
        </Link>
        <form action={logout}>
          <button type="submit" className="portal-out">
            <Icon name="logout" size={16} /> Keluar
          </button>
        </form>
      </header>
      <section className="portal-body" aria-labelledby="gp-title" style={{ maxWidth: 480 }}>
        <h1 id="gp-title">Halo, {me.name.split(" ")[0]}. Buat password baru</h1>
        <p className="portal-lead" style={{ marginBottom: 20 }}>
          Anda masuk dengan password sementara. Buat password baru milik Anda sendiri sebelum membuka aplikasi.
        </p>
        <ActionForm action={setNewPassword} className="form-section card" style={{ color: "var(--tinta)" }}>
          <input type="hidden" name="dest" value={next ?? ""} />
          <div className="field">
            <label htmlFor="gp-new">
              Password baru <span className="help">minimal 6 karakter</span>
            </label>
            <PasswordInput id="gp-new" name="next" autoComplete="new-password" minLength={6} required />
          </div>
          <div className="field">
            <label htmlFor="gp-confirm">Ulangi password baru</label>
            <PasswordInput id="gp-confirm" name="confirm" autoComplete="new-password" minLength={6} required />
          </div>
          <div>
            <SubmitButton>Simpan &amp; lanjut</SubmitButton>
          </div>
        </ActionForm>
      </section>
    </main>
  );
}
