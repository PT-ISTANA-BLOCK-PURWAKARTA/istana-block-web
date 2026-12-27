// Detail invoice penjualan: ringkasan, status, catat pembayaran (DP / lunas), ubah / cetak / hapus (draft).
import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { STATUS_LABEL } from "@/components/ops/delivery/status";
import type { DeliveryStatus } from "@/db/erp";
import { notFound, redirect } from "next/navigation";
import { ActionButton } from "@/components/erp/ActionButton";
import { SalesInvoicePaymentForm } from "@/components/erp/SalesInvoiceForm";
import { BackLink, PageHead } from "@/components/erp/ui";
import { deleteInvoiceTermin, deleteSalesInvoice, setSalesInvoiceStatus } from "@/app/akuntansi/actions/documents";
import { InvoiceTerminForm, type TerminFormValue } from "@/components/erp/InvoiceTerminForm";
import { quotationTerminPlan, terminLabel, terminPercent, terminRows } from "@/lib/erp/termin";
import { getDb, schema } from "@/db";
import { orderProgress } from "@/lib/erp/orders";
import { requireModule } from "@/lib/auth";
import { INVOICE_STATUS_LABEL, invoiceTotals, issuerOf, lineAmount, netUnitPrice, paidRows, paymentsOf, wibDay, type InvoiceLine } from "@/lib/erp/salesInvoice";
import { today } from "@/lib/erp/util";
import { shippedInvoiceIds } from "@/lib/erp/deliveryApproval";
import { invoiceStanding } from "@/lib/erp/invoiceStanding";
import { isServiceName } from "@/lib/erp/services";
import { DELIVERY_MODE_LABEL, deliveryModeOf } from "@/lib/erp/deliveryMode";

export const metadata = { title: "Invoice Penjualan" };
export const dynamic = "force-dynamic";

const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;
const pct = (v: number) => `${v.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;

export default async function InvoiceDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; t?: string; ubahTermin?: string }> }) {
  await requireModule("keuangan");
  const { id } = await params;
  const sp = await searchParams;
  const db = await getDb();
  const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
  if (!inv) notFound();
  // Invoice U-Ditch terpisah dari keuangan IB: dibuka di Anak Perusahaan.
  if (inv.issuer === "ud") redirect(`/anak-usaha/invoice-uditch/${inv.id}`);
  if (inv.issuer === "eib") redirect(`/anak-usaha/invoice-angkutan/${inv.id}`);
  const q = inv.quotationId ? await db.query.quotations.findFirst({ where: eq(schema.quotations.id, inv.quotationId) }) : undefined;
  const deliveries = inv.orderId ? await db.all<{ id: string; number: string; date: string; status: string; driver: string | null; plate: string | null; note: string | null; muatan: string | null }>(sql`
    select d.id, d.number, d.date, d.status, dr.name driver, v.plate, d.note,
      (select group_concat(replace(printf('%g', dl.qty), '.', ',') || ' ' || ol.unit || ' ' || coalesce(nullif(ol.description, ''), i.name), ', ') from ops_delivery_lines dl join ops_order_lines ol on ol.id = dl.order_line_id left join fin_items i on i.id = dl.item_id where dl.delivery_id = d.id) muatan
    from ops_deliveries d left join ops_drivers dr on dr.id = d.driver_id left join ops_vehicles v on v.id = d.vehicle_id
    where d.order_id = ${inv.orderId} order by d.date, d.number`) : [];
  // Sisa per barang (pesanan dari invoice − surat jalan yang tidak batal), seperti kotak "Kirim ke-n" app lama.
  const progress = inv.orderId ? await orderProgress(db, inv.orderId) : [];
  const items = inv.items as unknown as InvoiceLine[];
  // "Buat PO & sopir" (19/12/2026, sama dengan app kirim) hilang bila semua barang sudah ada surat jalannya; baris jasa / ongkos tidak dihitung.
  const orderStatus = inv.orderId ? (await db.get<{ status: string }>(sql`select status from ops_orders where id = ${inv.orderId}`))?.status : undefined;
  const hasGoods = items.some((it) => !isServiceName(it.name) && (Number(it.quantity) || 0) > 0);
  const canShip = inv.status !== "batal" && hasGoods && (!orderStatus || orderStatus === "batal" || progress.some((p) => p.qty - p.scheduled > 1e-9));
  const t = invoiceTotals(items, inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
  const standing = invoiceStanding(inv, t.grandTotal, (await shippedInvoiceIds(db, [inv])).has(inv.id));
  const date = inv.invoiceDate.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
  return (
    <>
      <BackLink href="/akuntansi/dokumen/invoice">Invoice Penjualan</BackLink>
      <PageHead title={inv.number} sub={`${issuerOf(inv.issuer).label} · ${inv.customerName} · ${date} · ${INVOICE_STATUS_LABEL[inv.status] ?? inv.status}`}>
        <Link href={`/akuntansi/cetak/invoice/${inv.id}`} className="btn btn-blue btn-sm">Cetak / PDF</Link>
        <Link href={`/internal/pesan?bagikan=${encodeURIComponent(`/akuntansi/dokumen/invoice/${inv.id}`)}`} prefetch={false} className="btn btn-ghost btn-sm">Kirim ke tim</Link>
        {canShip && <Link href={`/akuntansi/dokumen/invoice/${inv.id}/kirim`} className="btn btn-blue btn-sm" title="PO, surat jalan & tugas sopir sekaligus (atau diambil tamu / sewa mobil)">Buat PO &amp; sopir</Link>}
        <Link href={`/akuntansi/dokumen/invoice/baru?id=${inv.id}`} className="btn btn-ghost btn-sm">Ubah</Link>
        {inv.status === "draft" && <ActionButton action={deleteSalesInvoice.bind(null, inv.id)} label="Hapus" confirmText={`Hapus invoice ${inv.number}?${((inv.shipments ?? []) as unknown[]).length ? " Surat jalan / tugas kirim dari invoice ini ikut dihapus (stok kembali); yang sudah terkirim tidak diubah." : ""}`} className="btn btn-ghost btn-sm" />}
      </PageHead>
      {sp.ok && sp.ok !== "termin" && <p className="alert alert-ok">{sp.ok === "bayar" ? "Pembayaran tersimpan." : "Invoice tersimpan."}</p>}
      {standing.receivable > 0 && <p className="small"><span className="inv-tag inv-tag-piutang">Piutang</span> Barang sudah dikirim, belum lunas: sisa {rp(standing.receivable)}.</p>}
      {standing.state === "calon" && <p className="small"><span className="inv-tag">Belum jadi</span> Belum ada DP dan belum ada barang dikirim, jadi belum dihitung sebagai penjualan.</p>}
      <p className="small">
        Ubah status: {Object.entries(INVOICE_STATUS_LABEL).filter(([k]) => k !== inv.status).map(([k, l]) => <ActionButton key={k} action={setSalesInvoiceStatus.bind(null, inv.id, k)} label={l} className="link-btn" />)}
        {q && <> · Dari penawaran <Link href={`/akuntansi/dokumen/penawaran/${q.id}`}>{q.number}</Link></>}
        {inv.orderPoNumber && <> · PO pengiriman {inv.orderPoNumber}</>}
      </p>
      <dl className="kv">
        <dt>Kepada</dt><dd><b>{inv.customerName}</b>{inv.customerAddress && <div className="small pre">{inv.customerAddress}</div>}{inv.customerPhone && <div className="small">{inv.customerPhone}</div>}</dd>
        {inv.poNumber && <><dt>No. PO pelanggan</dt><dd>{inv.poNumber}</dd></>}
        <dt>Rekening</dt><dd>{[inv.bankName, inv.bankAccount].filter(Boolean).join(" · ") || "-"}</dd>
        <dt>Penanda tangan</dt><dd>{inv.signerName || "-"}</dd>
        {inv.note && <><dt>Catatan</dt><dd className="pre">{inv.note}</dd></>}
        <dt>Dibuat oleh</dt><dd>{inv.createdByName || "-"}</dd>
      </dl>
      <div className="admin-table">
        <table>
          <thead><tr><th className="num">Banyaknya</th><th>Satuan</th><th>Nama barang</th><th className="num">Harga satuan</th><th className="num">Jumlah</th></tr></thead>
          <tbody>{items.map((it, i) => <tr key={i}><td className="num">{Number(it.quantity).toLocaleString("id-ID")}</td><td>{it.unit}</td><td>{it.name}{it.keterangan && <div className="small muted">{it.keterangan}</div>}</td><td className="num">{rp(it.price)}{(it.discount || it.discountAmount) ? <div className="small muted">diskon {it.discount ? pct(it.discount) : `${rp(it.discountAmount!)}/satuan`} → {rp(Math.round(netUnitPrice(it)))}</div> : null}</td><td className="num">{rp(Math.round(lineAmount(it)))}</td></tr>)}</tbody>
          <tfoot>
            {t.discount > 0 && <><tr><td colSpan={4} className="num">Subtotal</td><td className="num">{rp(t.subtotal)}</td></tr><tr><td colSpan={4} className="num">{inv.discountPercent && !inv.discountAmount ? `Diskon ${pct(inv.discountPercent)}` : "Diskon"}</td><td className="num">-{rp(t.discount)}</td></tr></>}
            <tr><td colSpan={4} className="num">Total</td><td className="num">{rp(t.total)}</td></tr>
            {inv.ppnPercent > 0 && <tr><td colSpan={4} className="num">PPN {pct(inv.ppnPercent)}</td><td className="num">{rp(t.ppn)}</td></tr>}
            <tr><td colSpan={4} className="num"><b>Grand total</b></td><td className="num"><b>{rp(t.grandTotal)}</b></td></tr>
            {paidRows(inv, t).map(([l, v]) => <tr key={l}><td colSpan={4} className="num">{l === "Sisa" ? <b>Sisa</b> : l}</td><td className="num">{l === "Sisa" ? <b>{rp(v)}</b> : rp(v)}</td></tr>)}
          </tfoot>
        </table>
      </div>
      <h2 className="form-sub">Surat jalan</h2>
      {deliveries.length ? (
 <div className="inv-ships">
          {deliveries.map((d, i) => (
 <div key={d.id} className={d.status === "batal" ? "is-batal" : ""}>
              <b>Kirim ke-{i + 1}</b> · <Link href={`/akuntansi/dokumen/surat-jalan/${d.id}`}><b>{d.number}</b></Link> ({STATUS_LABEL[d.status as DeliveryStatus] ?? d.status}) · {d.muatan ?? "-"}
              {deliveryModeOf(d.note) !== "kirim" ? ` · ${DELIVERY_MODE_LABEL[deliveryModeOf(d.note)]}` : d.driver ? ` · ${d.driver}${d.plate ? ` / ${d.plate}` : ""}` : " · belum ditugaskan"} · {d.date}
              <Link href={`/akuntansi/cetak/surat-jalan/${d.id}`} target="_blank" className="inv-ship-btn">Surat jalan</Link>
              {d.status !== "batal" && <Link href={`/akuntansi/dokumen/surat-jalan/${d.id}/ubah`} className="inv-ship-btn">Ubah</Link>}
            </div>
          ))}
          {progress.map((p) => <div key={p.id} className="inv-ship-sisa">{p.name}: sisa {Math.max(0, p.qty - p.scheduled).toLocaleString("id-ID")} dari {p.qty.toLocaleString("id-ID")} {p.unit}</div>)}
        </div>
      ) : <p className="small muted">Belum ada surat jalan. Tekan <b>Buat PO &amp; sopir</b>: PO, surat jalan &amp; tugas sopir jadi sekaligus (sopir boleh dipilih nanti), atau diambil tamu / sewa mobil yang langsung selesai. Stok berkurang saat surat jalan dibuat.</p>}
      <h2 className="form-sub">Pengajuan pembayaran termin</h2>
      {(() => {
        // Termin 1 = uang muka invoice; termin ke-2 dst. persen diatur (20/12/2026, sama dengan app kirim). Status invoice tidak berubah.
        const plan = quotationTerminPlan(q?.terms as { label: string; lines: string }[] | undefined);
        const rows = terminRows(inv, t);
        const paid = Math.min(t.grandTotal, inv.paidAmount ?? 0);
        const nextNo = Math.max(0, ...rows.map((r) => r.no)) + 1;
        const used = rows.reduce((s, r) => s + r.amount, 0);
        const editing = rows.find((r) => !r.fromDownPayment && r.no === Number(sp.ubahTermin));
        const planned = plan.find((p) => p.no === nextNo);
        const restPct = t.grandTotal ? Math.max(0, Math.round(((t.grandTotal - used) / t.grandTotal) * 10000) / 100) : 0;
        const initial: TerminFormValue = editing
          ? { original: editing.no, no: editing.no, mode: editing.percent === null ? "nominal" : "persen", percent: editing.percent === null ? "" : String(editing.percent).replace(".", ","), amount: String(editing.amount), requestedAt: editing.requestedAt, label: editing.label ?? "", note: editing.note ?? "" }
          : { no: nextNo, mode: "persen", percent: String(planned?.percent ?? restPct).replace(".", ","), amount: "", requestedAt: today(), label: planned?.label ?? "", note: "" };
        let cumulative = 0;
        return (
          <>
            {plan.length > 0 && <p className="small muted">Syarat di surat penawaran: {plan.map((p) => `${p.no}. ${p.label}${p.percent !== null ? ` ${pct(p.percent)}` : ""}`).join(" · ")}</p>}
            {rows.length > 0 && (
              <div className="admin-table"><table>
                <thead><tr><th>Termin</th><th>Uraian</th><th className="num">Persen</th><th className="num">Jumlah</th><th>Status</th><th /></tr></thead>
                <tbody>{rows.map((r) => {
                  const before = cumulative; cumulative += r.amount;
                  const state = paid >= cumulative - 1 ? "Sudah dibayar" : paid > before ? `Dibayar sebagian (kurang ${rp(cumulative - paid)})` : "Belum dibayar";
                  return <tr key={r.no}><td>Ke-{r.no}</td><td>{terminLabel(r, plan)}<div className="small muted">{r.fromDownPayment ? "dari uang muka di invoice" : `diajukan ${r.requestedAt.split("-").reverse().join("/")}${r.byName ? ` · ${r.byName}` : ""}`}{r.note ? ` · ${r.note}` : ""}</div></td><td className="num">{pct(terminPercent(r, t.grandTotal))}</td><td className="num">{rp(r.amount)}</td><td>{state}</td>
                    <td><Link href={`/akuntansi/cetak/invoice/${inv.id}/termin/${r.no}`} className="link-btn">Cetak</Link>{!r.fromDownPayment && <> · <Link href={`?ubahTermin=${r.no}#termin`} className="link-btn">Ubah</Link> · <ActionButton action={deleteInvoiceTermin.bind(null, inv.id, r.no)} label="Hapus" confirmText={`Hapus pengajuan termin ke-${r.no} (${rp(r.amount)})?`} className="link-btn" /></>}</td></tr>;
                })}</tbody>
                <tfoot><tr><td colSpan={3} className="num">Total termin</td><td className="num">{rp(used)}</td><td colSpan={2}>sisa belum diajukan <b>{rp(Math.max(0, t.grandTotal - used))}</b></td></tr></tfoot>
              </table></div>
            )}
            {sp.ok === "termin" && <p className="alert alert-ok">Pengajuan termin ke-{sp.t} tersimpan. <Link href={`/akuntansi/cetak/invoice/${inv.id}/termin/${sp.t}`}>Cetak pengajuan</Link></p>}
            {inv.status !== "batal" && <div id="termin"><InvoiceTerminForm key={editing ? `u${editing.no}` : `b${nextNo}`} id={inv.id} grandTotal={t.grandTotal} othersByNo={Object.fromEntries(rows.map((r) => [r.no, r.amount]))} initial={initial} labelHint={terminLabel({ no: initial.no, label: null }, plan)} /></div>}
            <p className="small muted">Pengajuan termin tidak mengubah status invoice. Bila pembayaran termin sudah diterima, catat di Pembayaran diterima.</p>
          </>
        );
      })()}
      <h2 className="form-sub">Pembayaran diterima</h2>
      <p className="small muted">{inv.paidAmount ? `Tercatat ${rp(inv.paidAmount)}${paymentsOf(inv).length > 1 ? ` (${paymentsOf(inv).length}× bayar)` : ""}. Sisa ${rp(Math.max(0, t.grandTotal - inv.paidAmount))}.` : "Belum ada pembayaran tercatat."} DP boleh beberapa kali — tiap pembayaran satu baris. Status otomatis DP / Lunas.</p>
      <SalesInvoicePaymentForm id={inv.id} grandTotal={t.grandTotal} payments={paymentsOf(inv).map((p) => ({ ...p, paidAt: wibDay(new Date(p.paidAt)), method: p.method ?? null, note: p.note ?? null }))} downPayment={t.downPayment} today={today()} defaultMethod={inv.paymentMethod} />
    </>
  );
}
