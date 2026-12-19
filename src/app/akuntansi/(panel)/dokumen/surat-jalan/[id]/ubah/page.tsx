// Ubah surat jalan (Keuangan) — tanggal, catatan, jumlah & barang stok (termasuk reject). 10/12/2026.
// 19/12/2026: surat jalan = tugas sopir — selama belum berangkat, sopir, kendaraan & alamat kirim juga diubah di sini (sama dengan app kirim).
import { asc, eq, sql } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { DeliveryEditForm } from "@/components/erp/DeliveryEditForm";
import { BackLink, PageHead } from "@/components/erp/ui";
import { getDb, schema } from "@/db";
import { requireModule } from "@/lib/auth";
import { deliveryModeOf } from "@/lib/erp/deliveryMode";
import { assignOptions } from "@/lib/ops/assignOptions";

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
  const assignable = (d.status === "dijadwalkan" || d.status === "dimuat") && deliveryModeOf(d.note) === "kirim";
  const [order, opts, shared] = assignable ? await Promise.all([
    db.query.orders.findFirst({ where: eq(schema.orders.id, d.orderId) }),
    assignOptions(db, { driverId: d.driverId, vehicleId: d.vehicleId }),
    db.get<{ n: number }>(sql`select count(*) n from ops_deliveries where order_id = ${d.orderId} and status <> 'batal'`),
  ]) : [undefined, null, undefined];
  const lines = orderLines.map((ol) => {
    const mine = own.filter((l) => l.orderLineId === ol.id);
    const qty = mine.reduce((s, l) => s + l.qty, 0);
    return { orderLineId: ol.id, name: ol.description, unit: ol.unit, itemId: mine[0]?.itemId ?? ol.itemId, qty: qty ? String(qty).replace(".", ",") : "" };
  });
  return (
    <>
      <BackLink href={`/akuntansi/dokumen/surat-jalan/${id}`}>{d.number}</BackLink>
      <PageHead title={`Ubah ${d.number}`} sub={assignable ? "Tanggal, sopir & kendaraan, alamat, catatan, jumlah & barang stok — tugas sopir ikut berubah" : "Tanggal, catatan, jumlah & barang stok yang keluar"} />
      <DeliveryEditForm id={d.id} date={d.date} note={d.note ?? ""} lines={lines} items={catalog.map((c) => ({ value: c.id, label: `${c.code ? `${c.code} · ` : ""}${c.name}${c.unit ? ` (${c.unit})` : ""}` }))}
        assign={opts ? { driverId: d.driverId ?? "", vehicleId: d.vehicleId ?? "", drivers: opts.drivers, vehicles: opts.vehicles } : undefined}
        address={order ? { address: order.address, mapsUrl: order.mapsUrl, siteContact: order.siteContact, sharedCount: Number(shared?.n ?? 1) } : undefined} />
    </>
  );
}
