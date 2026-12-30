import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { SuratJalanPrint } from "@/components/erp/SuratJalanPrint";
import { getDb, schema } from "@/db";
import { opsAccess } from "@/lib/erp/ops";

export const metadata = { title: "Cetak surat jalan", robots: { index: false } };

export default async function CetakSuratJalan({ params }: { params: Promise<{ id: string }> }) {
  const { user: me } = await opsAccess();
  const { id } = await params;
  const db = await getDb();
  const d = await db.query.deliveries.findFirst({ where: eq(schema.deliveries.id, id) });
  if (!d) notFound();
  return <SuratJalanPrint db={db} d={d} ops back={`/operasional/pengiriman/${d.id}`} printedBy={me.name} />;
}
