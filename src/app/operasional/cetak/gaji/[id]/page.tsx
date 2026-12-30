import { notFound } from "next/navigation";
import { A5Fit } from "@/components/erp/A5Fit";
import { PrintButton } from "@/components/erp/PrintButton";
import { getDb } from "@/db";
import { sql } from "drizzle-orm";
import { requireAnak, requirePerm } from "@/lib/auth";
import { buildPayslipA5Html, getPayslipByIdWithMeta, PAYSLIP_A5_STYLE } from "@/lib/ops/payslip";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Cetak slip gaji (A5)", robots: { index: false } };

export default async function CetakSlipGaji({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDb();
  // Slip U-Ditch dicetak Lina (Anak Perusahaan); slip IB hanya Keuangan.
  const unit = (await db.get<{ unit: string }>(sql`select unit from ops_payslips where id = ${id}`))?.unit ?? "ib";
  if (unit === "uditch") await requireAnak("uditch", "keuangan");
  else await requirePerm("keuangan");
  const [slip, site] = await Promise.all([getPayslipByIdWithMeta(db, id), getSettings()]);
  if (!slip) notFound();

  const html = buildPayslipA5Html([slip], site);

  return (
    <div className="print-wrap">
      <style>{PAYSLIP_A5_STYLE}</style><A5Fit selector=".ps-sheet" />
      <div className="print-tools no-print" style={{ maxWidth: "210mm" }}>
        <a href={unit === "uditch" ? "/anak-usaha/gaji" : "/akuntansi/gaji"} className="btn btn-ghost btn-sm">
          ← Kembali ke Gaji
        </a>
        <PrintButton label="Cetak / Simpan PDF (A5)" />
      </div>
      <div className="ps-sheet-list" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
