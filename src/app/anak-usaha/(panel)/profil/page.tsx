import { PasswordForm, ProfileForm } from "@/components/auth/AccountForms";
import { BackLink, PageHead } from "@/components/erp/ui";
import { requireModule, userHandle } from "@/lib/auth";

export const metadata = { title: "Akun saya" };

export default async function AnakProfil() {
  const me = await requireModule("anak");
  return (
    <>
      <BackLink href="/anak-usaha">Kembali ke Ringkasan Anak Perusahaan</BackLink>
      <PageHead title="Akun saya" sub={userHandle(me)} />
      <div className="stack" style={{ gap: 20, maxWidth: 760 }}>
        <ProfileForm name={me.name} />
        <PasswordForm />
      </div>
    </>
  );
}
