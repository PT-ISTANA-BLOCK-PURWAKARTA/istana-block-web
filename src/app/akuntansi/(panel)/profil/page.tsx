import { PasswordForm, ProfileForm } from "@/components/auth/AccountForms";
import { BackLink, PageHead } from "@/components/erp/ui";
import { requireSales } from "@/lib/auth";
import { moduleHome } from "@/lib/roles";

export const metadata = { title: "Akun saya" };

export default async function Profil() {
  const me = await requireSales();
  return (
    <>
      <BackLink href={moduleHome(me.roles, "keuangan")}>Kembali ke Keuangan</BackLink>
      <PageHead title="Akun saya" sub={me.email ?? ""} />
      <div className="stack" style={{ gap: 20, maxWidth: 760 }}>
        <ProfileForm name={me.name} />
        <PasswordForm />
      </div>
    </>
  );
}
