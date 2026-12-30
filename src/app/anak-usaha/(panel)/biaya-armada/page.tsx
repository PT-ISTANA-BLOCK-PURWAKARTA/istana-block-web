import { PrintLink } from "@/components/docs/PrintLink";
import { FleetWorkspace } from "@/components/ops/fleet/FleetWorkspace";
import { requireAnak } from "@/lib/auth";
import { isDate, monthStart, today } from "@/lib/erp/util";
import { getFleetAlerts, listFleetExpenses, listFleetVehicles } from "@/lib/ops/fleet";
import { FLEET_START_DATE } from "@/lib/ops/shared/fleet";
import { can, canOpen } from "@/lib/roles";
import { ZahirPage } from "@/components/erp/ZahirPage";

export const dynamic = "force-dynamic";
export const metadata = { title: "Biaya armada" };

export default async function BiayaArmadaPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const [user, sp] = await Promise.all([requireAnak("ekspedisi", "keuangan"), searchParams]);
  const todayDate = today();

  // Default: semua data sejak awal pencatatan (seperti app lama), bukan hanya bulan berjalan.
  const defaultFrom = FLEET_START_DATE;
  const rawFrom = sp.from && isDate(sp.from) ? sp.from : defaultFrom;
  const from = rawFrom < FLEET_START_DATE ? FLEET_START_DATE : rawFrom;
  const to = sp.to && isDate(sp.to) ? sp.to : todayDate;

  const [expenses, vehicles] = await Promise.all([
    listFleetExpenses({ from, to }),
    listFleetVehicles(),
  ]);
  const alerts = getFleetAlerts(vehicles, todayDate);

  const canEdit = can(user.roles, "keuangan") || can(user.roles, "pengiriman") || can(user.roles, "ekspedisi");
  const canApprove =
    can(user.roles, "keuangan") ||
    can(user.roles, "laporan") ||
    can(user.roles, "ttd_pimpinan") ||
    can(user.roles, "setujui_qc");

  return (
    <ZahirPage title="Biaya armada" sub="Catat biaya operasional, servis & suku cadang, sewa, pendapatan lain, perjalanan (trip), dan tagihan tempo armada." hub="/anak-usaha/menu/ekspedisi" actions={<PrintLink href={`/anak-usaha/cetak/cashflow-ekspedisi?from=${from}&to=${to}`} title={`Cashflow ekspedisi ${from} sd ${to}`} className="btn btn-ghost btn-sm">Laporan A4</PrintLink>}>
      <FleetWorkspace
        initialExpenses={expenses}
        vehicles={vehicles}
        alerts={alerts}
        initialFrom={from}
        initialTo={to}
        todayDate={todayDate}
        canEdit={canEdit}
        canApprove={canApprove}
        armadaHref={canOpen(user.roles, "operasional") ? "/operasional/armada" : null}
      />
    </ZahirPage>
  );
}
