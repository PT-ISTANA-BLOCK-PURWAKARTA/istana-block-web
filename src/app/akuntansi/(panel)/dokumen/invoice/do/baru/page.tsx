// DO baru (toko / material, tempo).
import { asc, eq } from "drizzle-orm";
import { DeliveryOrderForm } from "@/components/erp/DeliveryOrderForms";
import { BackLink, PageHead } from "@/components/erp/ui";
import { getDb, schema } from "@/db";
import { requireModule } from "@/lib/auth";
import { today } from "@/lib/erp/util";

export const metadata = { title: "DO baru" };
export const dynamic = "force-dynamic";

export default async function DoBaru() {
  await requireModule("keuangan");
  const db = await getDb();
  const catalog = await db.select({ id: schema.items.id, code: schema.items.code, name: schema.items.name, unit: schema.items.unit }).from(schema.items).where(eq(schema.items.active, true)).orderBy(asc(schema.items.name));
  return (
    <>
      <BackLink href="/akuntansi/dokumen/invoice/do">DO toko / material</BackLink>
      <PageHead title="DO baru" sub="Toko / perusahaan / material · tempo" />
      <DeliveryOrderForm initial={{ doDate: today(), customerName: "", customerPhone: "", address: "", terms: "Tempo", note: "", items: [] }} items={catalog.map((c) => ({ value: c.id, label: `${c.code ? `${c.code} · ` : ""}${c.name}${c.unit ? ` (${c.unit})` : ""}`, name: c.name, unit: c.unit ?? undefined }))} />
    </>
  );
}
