import "../ops.css";
import type { Metadata } from "next";
import { ClusterTabs, type Cluster } from "@/components/panel/ClusterTabs";
import { OpsShell } from "@/components/panel/OpsShell";
import type { ShellItem } from "@/components/panel/PanelNav";
import { allowed, OPS_MENU } from "@/lib/erp/menus";
import { opsAccess } from "@/lib/erp/ops";
import { DutyBar } from "@/components/ops/duty/DutyBar";
import { OpsAlarmListener } from "@/components/ops/OpsAlarmListener";
import { myTodayCount } from "@/lib/ops/calendar";
import { backupOverdue } from "@/lib/ops/security";
import { qcPending } from "@/lib/ops/qc";
import { can } from "@/lib/roles";

export const metadata: Metadata = { title: { default: "Operasional", template: "%s · Operasional Istana Block" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function OperasionalLayout({ children }: { children: React.ReactNode }) {
  const { user } = await opsAccess();
  // Angka di menu: pekerjaan QC yang menunggu & acara saya hari ini. Kueri hanya jalan bila akun berhak.
  const [qc, today, overdue] = await Promise.all([
    qcPending(user).catch(() => null),
    can(user.roles, "kalender") ? myTodayCount(user).catch(() => 0) : 0,
    can(user.roles, "keamanan") ? backupOverdue().catch(() => false) : false,
  ]);
  const badges: Record<string, number | string> = { "/operasional/qc": qc?.total ?? 0, "/operasional/kalender": today, "/operasional/keamanan": overdue ? "!" : 0 };

  const items: (ShellItem & { short?: string })[] = [];
  const clusters: Cluster[] = [];
  for (const e of OPS_MENU) {
    const tabs = e.tabs.filter((t) => allowed(user.roles, t));
    if (!tabs.length) continue;
    const badge = tabs.map((t) => badges[t.href]).find(Boolean);
    items.push({ href: tabs[0].href, label: e.label, short: e.short, icon: e.icon, group: e.group, bottom: e.bottom, also: tabs.slice(1).map((t) => t.href), ...(badge ? { badge } : {}) });
    if (tabs.length > 1) clusters.push({ tabs: tabs.map((t) => ({ href: t.href, label: t.label })) });
  }
  return (
    <OpsShell items={items} user={user}>
      <DutyBar me={user} />
      <OpsAlarmListener />
      <ClusterTabs clusters={clusters} />
      {children}
    </OpsShell>
  );
}
