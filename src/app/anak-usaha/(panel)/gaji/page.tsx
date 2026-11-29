// Slip Gaji U-Ditch (Anak Perusahaan): sistem slip gaji yang sama dengan Keuangan IB (mingguan Jumat–Kamis / bulanan,
// cetak A5 Utama + Copy), tapi slipnya terpisah (unit uditch) dan total bersihnya otomatis keluar dari saldo Lina di
// Operational U-Ditch (A10 Gaji, bawaan Cash Lina — sumber dana bisa dipindah di sana). Keputusan pemilik 29/11/2026.
import Link from "next/link";
import { PayslipWorkspace } from "@/components/ops/payslip/PayslipWorkspace";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { getDb } from "@/db";
import { requireAnak } from "@/lib/auth";
import { getPayslipSigners, getPayslipsWithMeta, nextThursday, toDay } from "@/lib/ops/payslip";
import { can } from "@/lib/roles";

export const metadata = { title: "Slip Gaji U-Ditch" };
export const dynamic = "force-dynamic";

export default async function SlipGajiUditch() {
  const user = await requireAnak("uditch", "keuangan");
  const canEdit = can(user.roles, "keuangan") || can(user.roles, "uditch");
  const db = await getDb();
  const today = toDay();
  const [slips, signers] = await Promise.all([getPayslipsWithMeta(db, { unit: "uditch" }), getPayslipSigners(db)]);
  return (
    <ZahirPage
      title="Slip Gaji U-Ditch"
      sub={<>Slip gaji pekerja U-Ditch (format sama dengan gaji IB, cetak A5). Total bersih tiap slip otomatis jadi uang keluar <b>A10 Gaji</b> di <Link href="/anak-usaha/uditch">Operational U-Ditch</Link> (bawaan Cash Lina).</>}
      hub="/anak-usaha/menu/uditch"
    >
      <PayslipWorkspace
        unit="uditch"
        today={today}
        canEdit={canEdit}
        currentUserId={user.id}
        initialSlips={slips}
        signers={signers}
        kasbonBalances={[]}
        initialRecapPayday={nextThursday(today)}
        initialRecapGroups={[]}
      />
    </ZahirPage>
  );
}
