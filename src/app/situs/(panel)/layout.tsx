import type { Metadata } from "next";
import { PanelShell } from "@/components/panel/PanelShell";
import { situsItems } from "@/lib/erp/menus";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: { default: "Situs", template: "%s · Situs Istana Block" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <PanelShell module="web" tag="Situs" items={situsItems(admin.roles.includes("owner"))} user={admin}>
      {children}
    </PanelShell>
  );
}
