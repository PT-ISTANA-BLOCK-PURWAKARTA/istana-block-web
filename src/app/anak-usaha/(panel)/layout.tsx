import type { Metadata } from "next";
import { PanelShell } from "@/components/panel/PanelShell";
import { requireModule } from "@/lib/auth";
import { ANAK_ITEMS } from "@/lib/erp/menus";

export const metadata: Metadata = { title: { default: "Anak Perusahaan", template: "%s · Anak Perusahaan Istana Block" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AnakUsahaLayout({ children }: { children: React.ReactNode }) {
  const user = await requireModule("anak");
  return (
    <PanelShell module="anak" tag="Anak Perusahaan" items={ANAK_ITEMS} user={user} layout="top">
      {children}
    </PanelShell>
  );
}
