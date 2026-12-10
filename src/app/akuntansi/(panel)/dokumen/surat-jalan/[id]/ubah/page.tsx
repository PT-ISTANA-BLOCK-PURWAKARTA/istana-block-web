// Ubah surat jalan (Keuangan) — tanggal, catatan, jumlah & barang stok (termasuk reject). 10/12/2026.
import { asc, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { DeliveryEditForm } from "@/components/erp/DeliveryEditForm";
import { BackLink, PageHead } from "@/components/erp/ui";
import { getDb, schema } from "@/db";
import { requireModule } from "@/lib/auth";

export const metadata = { title: "Ubah surat jalan" };
export const dynamic = "force-dynamic";

export default async function UbahSuratJalan({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("keuangan");
  const { id } = await params;
  const db = await getDb();
  const d = await db.query.deliveries.findFirst({ where: eq(schema.deliveries.id, id) });
  if (!d) notFound();
  if (d.status === "batal") redirect(`/akuntansi/dokumen/surat-jalan/${id}`);
  const [orderLines, own, catalog] = await Promise.all([
    db.select().from(schema.orderLines).where(eq(schema.orderLines.orderId, d.orderId)).orderBy(asc(schema.orderLines.sort)),
    db.select().from(schema.deliveryLines).where(eq(schema.deliveryLines.deliveryId, id)),
    db.select({ id: schema.items.id, code: schema.items.code, name: schema.items.name, unit: schema.items.unit }).from(schema.items).where(eq(schema.items.active, true)).orderBy(asc(schema.items.name)),
  ]);
  const lines = orderLines.map((ol) => {
    const mine = own.filter((l) => l.orderLineId === ol.id);
    const qty = mine.reduce((s, l) => s + l.qty, 0);
    return { orderLineId: ol.id, name: ol.description, unit: ol.unit, itemId: mine[0]?.itemId ?? ol.itemId, qty: qty ? String(qty).replace(".", ",") : "" };
  });
  return (
    <>
      <BackLink href={`/akuntansi/dokumen/surat-jalan/${id}`}>{d.number}</BackLink>
      <PageHead title={`Ubah ${d.number}`} sub="Tanggal, catatan, jumlah & barang stok yang keluar" />
      <DeliveryEditForm id={d.id} date={d.date} note={d.note ?? ""} lines={lines} items={catalog.map((c) => ({ value: c.id, label: `${c.code ? `${c.code} · ` : ""}${c.name}${c.unit ? ` (${c.unit})` : ""}` }))} />
    </>
  );
}
