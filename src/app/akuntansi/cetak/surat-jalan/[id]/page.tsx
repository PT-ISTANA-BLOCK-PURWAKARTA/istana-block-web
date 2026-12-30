// Cetak surat jalan dari invoice (pengiriman ops_deliveries) format Zahir: Lembar Asli + Copy, tanpa harga.
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { SuratJalanPrint } from "@/components/erp/SuratJalanPrint";
import { getDb, schema } from "@/db";
import { requireAnyModule } from "@/lib/auth";
import { can } from "@/lib/roles";

export const metadata = { title: "Cetak surat jalan", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CetakSuratJalan({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAnyModule("keuangan", "anak");
  const { id } = await params;
  const db = await getDb();
  const d = await db.query.deliveries.findFirst({ where: eq(schema.deliveries.id, id) });
  if (!d) notFound();
  // Surat jalan U-Ditch (SJ-UD/…) boleh dicetak PIC U-Ditch; surat jalan IB hanya Keuangan.
  const ud = d.number.startsWith("SJ-UD/");
  if (!can(me.roles, "keuangan") && !(can(me.roles, "jual") && !ud) && !(ud && can(me.roles, "uditch"))) notFound();
  return <SuratJalanPrint db={db} d={d} back={ud ? "/anak-usaha/surat-jalan-uditch" : `/akuntansi/dokumen/surat-jalan/${d.id}`} printedBy={me.name} />;
}
