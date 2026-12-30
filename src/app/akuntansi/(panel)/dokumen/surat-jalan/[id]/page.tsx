// Detail surat jalan (Keuangan): isi muatan, status perjalanan, penugasan sopir (oleh Operasional), riwayat, cetak.
import { PrintLink } from "@/components/docs/PrintLink";
import { ShareButton } from "@/components/team/ShareButton";
import Link from "next/link";
import { asc, desc, eq, or, sql } from "drizzle-orm";
import { AssignForm } from "@/components/ops/delivery/AssignForm";
import { notFound } from "next/navigation";
import { STATUS_LABEL } from "@/components/ops/delivery/status";
import { BackLink, PageHead } from "@/components/erp/ui";
import { getDb, schema } from "@/db";
import { requireSales } from "@/lib/auth";
import { deliveryItems, isPosted } from "@/lib/erp/ops";
import { formatQty } from "@/lib/erp/util";
import { deliveryModeOf } from "@/lib/erp/deliveryMode";

export const metadata = { title: "Surat Jalan" };
export const dynamic = "force-dynamic";

export default async function SuratJalanDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  await requireSales();
  const { id } = await params;
  const sp = await searchParams;
  const db = await getDb();
  const d = await db.query.deliveries.findFirst({ where: eq(schema.deliveries.id, id) });
  if (!d) notFound();
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.id, d.orderId) });
  const [contact, driver, vehicle, items, history, inv] = await Promise.all([
    order ? db.query.contacts.findFirst({ where: eq(schema.contacts.id, order.contactId) }) : undefined,
    d.driverId ? db.query.drivers.findFirst({ where: eq(schema.drivers.id, d.driverId) }) : undefined,
    d.vehicleId ? db.query.vehicles.findFirst({ where: eq(schema.vehicles.id, d.vehicleId) }) : undefined,
    deliveryItems(db, [d.id]),
    db.select().from(schema.deliveryHistory).where(eq(schema.deliveryHistory.deliveryId, d.id)).orderBy(desc(schema.deliveryHistory.createdAt)).limit(30),
    db.get<{ id: string; number: string }>(sql`select id, number from ops_sales_invoices where order_id = ${d.orderId} limit 1`),
  ]);
  const posted = isPosted(d.status, d.departedAt);
  // Pesan setelah "Buat PO & sopir" (ok=baru, dulu ok=1) atau Ubah surat jalan (ok=ubah) — 19/12/2026.
  const mode = deliveryModeOf(d.note);
  const okText = !sp.ok ? null
    : sp.ok === "ubah" ? "Perubahan surat jalan tersimpan — tugas sopir ikut berubah."
    : mode === "ambil" ? "PO & surat jalan dibuat — diambil tamu, langsung selesai. Stok sudah berkurang."
    : mode === "sewa" ? "PO & surat jalan dibuat — kita sewa mobil, langsung selesai. Stok sudah berkurang."
    : driver ? `PO, surat jalan & tugas sopir dibuat — ${driver.name} sudah diberi tahu di aplikasi Sopir. Stok sudah berkurang.`
    : "PO & surat jalan dibuat, stok sudah berkurang. Tugaskan sopir di bawah ini (atau nanti dari Operasional).";
  // Dari surat jalan langsung tugaskan sopir & armada (jadi tugas di aplikasi Sopir), selama belum berangkat.
  const canAssign = d.status === "dijadwalkan" || d.status === "dimuat";
  const [vehicles, drivers] = canAssign ? await Promise.all([
    db.select().from(schema.vehicles).where(d.vehicleId ? or(eq(schema.vehicles.active, true), eq(schema.vehicles.id, d.vehicleId)) : eq(schema.vehicles.active, true)).orderBy(asc(schema.vehicles.plate)),
    db.select().from(schema.drivers).where(d.driverId ? or(eq(schema.drivers.active, true), eq(schema.drivers.id, d.driverId)) : eq(schema.drivers.active, true)).orderBy(asc(schema.drivers.name)),
  ]) : [[], []];
  return (
    <>
      <BackLink href="/akuntansi/dokumen/surat-jalan">Surat Jalan</BackLink>
      <PageHead title={d.number} sub={`${contact?.name ?? "-"} · ${d.date} · ${STATUS_LABEL[d.status] ?? d.status}`}>
        <PrintLink href={`/akuntansi/cetak/surat-jalan/${d.id}`} title={`Surat jalan ${d.number}`} className="btn btn-blue btn-sm">Preview & cetak</PrintLink>
        <ShareButton />
        {d.status !== "batal" && <Link href={`/akuntansi/dokumen/surat-jalan/${d.id}/ubah`} className="btn btn-ghost btn-sm">Ubah</Link>}
        {inv && <Link href={`/akuntansi/dokumen/invoice/${inv.id}`} className="btn btn-ghost btn-sm">Invoice {inv.number}</Link>}
      </PageHead>
      {okText && <p className="alert alert-ok">{okText}</p>}
      {canAssign && <section className="form-section"><h2 className="form-sub">Tugaskan sopir & armada</h2><AssignForm id={d.id} vehicleId={d.vehicleId} driverId={d.driverId} vehicles={vehicles} drivers={drivers} /></section>}
      <dl className="kv">
        <dt>PO pengiriman</dt><dd>{order?.number ?? "-"}{order?.customerRef ? ` · PO pelanggan ${order.customerRef}` : ""}</dd>
        <dt>Alamat kirim</dt><dd className="pre">{order?.address || "-"}{order?.mapsUrl && <> · <a href={order.mapsUrl} target="_blank" rel="noreferrer">peta</a></>}</dd>
        {order?.siteContact && <><dt>Kontak lokasi</dt><dd>{order.siteContact}</dd></>}
        <dt>Sopir / armada</dt><dd>{mode === "ambil" ? `Diambil tamu${d.receivedBy ? ` · ${d.receivedBy}` : ""}` : mode === "sewa" ? "Kita sewa mobil (lihat catatan & riwayat)" : driver ? `${driver.name}${vehicle ? ` · ${vehicle.plate}` : ""}` : <span className="muted">Belum ditugaskan</span>}</dd>
        <dt>Stok keluar</dt><dd>{d.status === "batal" ? "Batal — stok dikembalikan" : `Sudah dikurangi saat surat jalan dibuat${posted ? " · truk sudah berangkat" : ""}`}</dd>
        {d.note && <><dt>Catatan</dt><dd className="pre">{d.note}</dd></>}
      </dl>
      <div className="admin-table">
        <table>
          <thead><tr><th>No</th><th>Barang</th><th className="num">Qty</th><th>Satuan</th></tr></thead>
          <tbody>{(items.get(d.id) ?? []).map((l, i) => <tr key={i}><td>{i + 1}</td><td>{l.name}</td><td className="num">{formatQty(l.qty)}</td><td>{l.unit}</td></tr>)}</tbody>
        </table>
      </div>
      <h2 className="form-sub">Riwayat</h2>
      <ul className="small">
        {history.map((h) => <li key={h.id}>{h.createdAt.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" })} · {STATUS_LABEL[h.toStatus] ?? h.toStatus}{h.note ? ` — ${h.note}` : ""}</li>)}
      </ul>
    </>
  );
}
