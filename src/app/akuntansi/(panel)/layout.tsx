import type { Metadata } from "next";
import { PanelShell } from "@/components/panel/PanelShell";
import { ClusterTabs, type Cluster } from "@/components/panel/ClusterTabs";
import { KEUANGAN_ITEMS, SALES_ITEMS, SALES_TABS } from "@/lib/erp/menus";
import { requireSales } from "@/lib/auth";
import { salesOnly } from "@/lib/roles";

export const metadata: Metadata = { title: { default: "Keuangan", template: "%s · Keuangan Istana Block" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const CLUSTERS: Cluster[] = [{ tabs: SALES_TABS }];

export default async function KeuanganLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSales();
  return (
    <PanelShell module="keuangan" tag="Keuangan" items={salesOnly(user.roles) ? SALES_ITEMS : KEUANGAN_ITEMS} user={user} layout="top">
      <ClusterTabs clusters={CLUSTERS} />
      {children}
    </PanelShell>
  );
}
