// Detail Invoice U-Ditch (PT. Istana Block · U-Ditch) & Invoice IBN (CV. Istana Bangun Nusantara): barang, status, pembayaran, cetak.
// Pembayaran otomatis tercatat di Operational U-Ditch (U-Ditch: M03, IBN: M04) → saldo TF Lina / Cash Lina bertambah. Tidak masuk keuangan IB.
import { PrintLink } from "@/components/docs/PrintLink";
import { ShareButton } from "@/components/team/ShareButton";
import Link from "next/link";
import { eq, like, or, sql } from "drizzle-orm";
import { STATUS_LABEL } from "@/components/ops/delivery/status";
import type { DeliveryStatus } from "@/db/erp";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/erp/ActionButton";
import { SalesInvoicePaymentForm } from "@/components/erp/SalesInvoiceForm";
import { deleteSalesInvoice, setSalesInvoiceStatus } from "@/app/akuntansi/actions/documents";
import { getDb, schema } from "@/db";
import { requireAnak } from "@/lib/auth";
import { INVOICE_STATUS_LABEL, invoiceTotals, lineAmount, netUnitPrice, paymentsOf, UDITCH_PAYMENT_METHODS, wibDay, type InvoiceLine } from "@/lib/erp/salesInvoice";
import { tgl, today } from "@/lib/erp/util";
import { orderProgress } from "@/lib/erp/orders";
import { isServiceName } from "@/lib/erp/services";
import { DELIVERY_MODE_LABEL, deliveryModeOf } from "@/lib/erp/deliveryMode";
import { ACCOUNT_BY_KEY, type UditchAccount } from "@/lib/ops/uditch";
import { can } from "@/lib/roles";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { UDITCH_INVOICE_COMPANY, UDITCH_INVOICE_PATH, UDITCH_INVOICE_TITLE, type UditchIssuer } from "@/components/erp/anak/UditchInvoiceEditor";

export const metadata = { title: "Invoice U-Ditch" };
export const dynamic = "force-dynamic";

const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;

export default async function InvoiceUditchDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const user = await requireAnak("uditch", "keuangan");
  const canEdit = can(user.roles, "keuangan") || can(user.roles, "uditch");
  const { id } = await params;
  const sp = await searchParams;
  const db = await getDb();
  const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
  if (!inv || (inv.issuer !== "ud" && inv.issuer !== "ibn")) notFound();
  const issuer = inv.issuer as UditchIssuer;
  const base = UDITCH_INVOICE_PATH[issuer];
  const income = issuer === "ibn" ? "M04 Penjualan Material" : "M03 Penjualan U-Ditch";
  const sj = inv.orderId ? await db.all<{ id: string; number: string; date: string; status: string; driver: string | null; plate: string | null; note: string | null }>(sql`select d.id, d.number, d.date, d.status, dr.name driver, v.plate, d.note from ops_deliveries d left join ops_drivers dr on dr.id = d.driver_id left join ops_vehicles v on v.id = d.vehicle_id where d.order_id = ${inv.orderId} order by d.date, d.number`) : [];
  const entries = await db.query.uditchEntries.findMany({ where: or(eq(schema.uditchEntries.sourceKey, `invoice:${inv.id}`), like(schema.uditchEntries.sourceKey, `invoice:${inv.id}:%`)), orderBy: (e, { asc }) => [asc(e.entryDate), asc(e.sourceKey)] });
  const items = inv.items as unknown as InvoiceLine[];
  // "Buat PO & sopir" hilang bila semua barang sudah ada surat jalannya; baris jasa / ongkos tidak dihitung (19/12/2026).
  const orderStatus = inv.orderId ? (await db.get<{ status: string }>(sql`select status from ops_orders where id = ${inv.orderId}`))?.status : undefined;
  const progress = inv.orderId && orderStatus && orderStatus !== "batal" ? await orderProgress(db, inv.orderId) : [];
  const canShip = inv.status !== "batal" && items.some((it) => !isServiceName(it.name) && (Number(it.quantity) || 0) > 0) && (!orderStatus || orderStatus === "batal" || progress.some((p) => p.qty - p.scheduled > 1e-9));
  const t = invoiceTotals(items, inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
  return (
    <ZahirPage title={inv.number} sub={`${UDITCH_INVOICE_COMPANY[issuer]} · ${UDITCH_INVOICE_TITLE[issuer]} · ${inv.customerName} · ${tgl(wibDay(inv.invoiceDate))} · ${INVOICE_STATUS_LABEL[inv.status] ?? inv.status}`} hub={base} actions={<>
        <PrintLink href={`/akuntansi/cetak/invoice/${inv.id}`} title={`Invoice ${inv.number}`} className="btn btn-blue btn-sm">Preview & cetak</PrintLink>
        <ShareButton />
        {canEdit && issuer === "ud" && canShip && <Link href={`/anak-usaha/invoice-uditch/${inv.id}/kirim`} className="btn btn-blue btn-sm">Buat PO &amp; sopir</Link>}
        {canEdit && <Link href={`${base}/baru?id=${inv.id}`} className="btn btn-ghost btn-sm">Ubah</Link>}
        {canEdit && inv.status === "draft" && <ActionButton action={deleteSalesInvoice.bind(null, inv.id)} label="Hapus" confirmText={`Hapus invoice ${inv.number}?`} className="btn btn-ghost btn-sm" />}
      </>}>
      {sp.ok && <p className="alert alert-ok">{sp.ok === "bayar" ? "Pembayaran tersimpan dan tercatat di Operational U-Ditch." : "Invoice tersimpan."}</p>}
      {canEdit && <p className="small">Ubah status: {Object.entries(INVOICE_STATUS_LABEL).filter(([k]) => k !== inv.status).map(([k, l]) => <ActionButton key={k} action={setSalesInvoiceStatus.bind(null, inv.id, k)} label={l} className="link-btn" />)}</p>}
      <dl className="kv">
        <dt>Kepada</dt><dd><b>{inv.customerName}</b>{inv.customerAddress && <div className="small pre">{inv.customerAddress}</div>}{inv.customerPhone && <div className="small">{inv.customerPhone}</div>}</dd>
        {inv.poNumber && <><dt>No. PO</dt><dd>{inv.poNumber}</dd></>}
        <dt>Rekening</dt><dd>{[inv.bankName, inv.bankAccount].filter(Boolean).join(" · ") || "-"}</dd>
        <dt>Penanda tangan</dt><dd>{inv.signerName || "-"}</dd>
        {inv.note && <><dt>Catatan</dt><dd className="pre">{inv.note}</dd></>}
      </dl>
      <div className="admin-table">
        <table>
          <thead><tr><th className="num">Banyaknya</th><th>Satuan</th><th>Nama barang</th><th className="num">Harga</th><th className="num">Jumlah</th></tr></thead>
          <tbody>{items.map((it, i) => <tr key={i}><td className="num">{Number(it.quantity).toLocaleString("id-ID")}</td><td>{it.unit}</td><td>{it.name}{it.keterangan && <div className="small muted">{it.keterangan}</div>}</td><td className="num">{rp(it.price)}{(it.discount || it.discountAmount) ? <div className="small muted">diskon {it.discount ? `${it.discount}%` : `${rp(it.discountAmount!)}/satuan`} → {rp(Math.round(netUnitPrice(it)))}</div> : null}</td><td className="num">{rp(Math.round(lineAmount(it)))}</td></tr>)}</tbody>
          <tfoot>
            {t.discount > 0 && <tr><td colSpan={4} className="num">Subtotal / diskon</td><td className="num">{rp(t.subtotal)} / -{rp(t.discount)}</td></tr>}
            {t.ppn > 0 && <tr><td colSpan={4} className="num">Total / PPN {inv.ppnPercent}%</td><td className="num">{rp(t.total)} / {rp(t.ppn)}</td></tr>}
            <tr><td colSpan={4} className="num"><b>Grand total</b></td><td className="num"><b>{rp(t.grandTotal)}</b></td></tr>
            {t.downPayment !== null && <tr><td colSpan={4} className="num">Uang muka / sisa</td><td className="num">{rp(t.downPayment)} / {rp(t.remaining ?? 0)}</td></tr>}
          </tfoot>
        </table>
      </div>
      {issuer === "ud" && <h2 className="form-sub">Surat jalan U-Ditch</h2>}
      {issuer !== "ud" ? null : sj.length ? (
        <div className="admin-table"><table><thead><tr><th>No. SJ</th><th>Tanggal</th><th>Sopir / plat</th><th>Status</th><th /></tr></thead><tbody>
          {sj.map((d) => <tr key={d.id}><td><b>{d.number}</b></td><td>{tgl(d.date)}</td><td>{deliveryModeOf(d.note) !== "kirim" ? DELIVERY_MODE_LABEL[deliveryModeOf(d.note)] : [d.driver, d.plate].filter(Boolean).join(" · ") || "belum ditugaskan"}</td><td>{STATUS_LABEL[d.status as DeliveryStatus] ?? d.status}</td><td><PrintLink href={`/akuntansi/cetak/surat-jalan/${d.id}`} title={`Surat jalan ${d.number}`} className="link-btn" plain>Preview & cetak</PrintLink></td></tr>)}
        </tbody></table></div>
      ) : <p className="small muted">Belum ada surat jalan. Tekan <b>Buat PO &amp; sopir</b> untuk mengirim barang invoice ini (dikirim sopir, diambil tamu, atau sewa mobil).</p>}
      <h2 className="form-sub">Pembayaran diterima</h2>
      <p className="small muted">
        {inv.paidAmount ? `Tercatat ${rp(inv.paidAmount)}${inv.paidAt ? ` pada ${tgl(wibDay(inv.paidAt))}` : ""}${inv.paymentMethod ? ` · ${inv.paymentMethod}` : ""}${inv.paidByName ? ` · oleh ${inv.paidByName}` : ""}. Sisa ${rp(Math.max(0, t.grandTotal - inv.paidAmount))}.` : "Belum ada pembayaran tercatat."}
      </p>
      <p className="small">
        {entries.length ? (
          <>Masuk Operational U-Ditch: {entries.map((entry, i) => <span key={entry.id}>{i > 0 && "; "}<b>{ACCOUNT_BY_KEY[entry.account as UditchAccount]?.label ?? entry.account}</b> {rp(entry.total)} tanggal {tgl(entry.entryDate)}</span>)} ({income}) · </>
        ) : (
          <>Pembayaran akan otomatis masuk Operational U-Ditch (tunai → Cash Lina, transfer → TF Lina) · </>
        )}
        <Link href="/anak-usaha/uditch">Buka Operational U-Ditch</Link>
      </p>
      {canEdit && <SalesInvoicePaymentForm id={inv.id} grandTotal={t.grandTotal} methods={UDITCH_PAYMENT_METHODS} payments={paymentsOf(inv).map((p) => ({ ...p, paidAt: wibDay(new Date(p.paidAt)), method: p.method ?? null, note: p.note ?? null }))} downPayment={t.downPayment} today={today()} defaultMethod={inv.paymentMethod ?? UDITCH_PAYMENT_METHODS[0]} />}
    </ZahirPage>
  );
}
