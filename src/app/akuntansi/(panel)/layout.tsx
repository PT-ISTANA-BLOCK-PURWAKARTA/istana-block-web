import type { Metadata } from "next";
import { PanelShell } from "@/components/panel/PanelShell";
import { ClusterTabs, type Cluster } from "@/components/panel/ClusterTabs";
import { KEUANGAN_ITEMS } from "@/lib/erp/menus";
import { requireModule } from "@/lib/auth";

export const metadata: Metadata = { title: { default: "Keuangan", template: "%s · Keuangan Istana Block" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const CLUSTERS: Cluster[] = [{ tabs: [
  { href: "/akuntansi/dokumen/penawaran", label: "Surat penawaran harga" },
  { href: "/akuntansi/dokumen/invoice", label: "Invoice" },
  { href: "/akuntansi/dokumen/surat-jalan", label: "Surat jalan" },
] }];

export default async function KeuanganLayout({ children }: { children: React.ReactNode }) {
  const user = await requireModule("keuangan");
  return (
    <PanelShell module="keuangan" tag="Keuangan" items={KEUANGAN_ITEMS} user={user} layout="top">
      <ClusterTabs clusters={CLUSTERS} />
      {children}
    </PanelShell>
  );
}
