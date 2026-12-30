// Detail invoice penjualan: ringkasan, status, catat pembayaran (DP / lunas), ubah / cetak / hapus (draft).
import { PrintLink } from "@/components/docs/PrintLink";
import { ShareButton } from "@/components/team/ShareButton";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { ActionButton } from "@/components/erp/ActionButton";
import { SalesInvoicePaymentForm } from "@/components/erp/SalesInvoiceForm";
import { BackLink, PageHead } from "@/components/erp/ui";
import { deleteInvoiceTermin, deleteSalesInvoice, setSalesInvoiceStatus } from "@/app/akuntansi/actions/documents";
import { InvoiceTerminForm, type TerminFormValue } from "@/components/erp/InvoiceTerminForm";
import { quotationTerminPlan, terminLabel, terminPercent, terminRows } from "@/lib/erp/termin";
import { getDb, schema } from "@/db";
import { requireSales } from "@/lib/auth";
import { INVOICE_STATUS_LABEL, invoiceTotals, issuerOf, lineAmount, netUnitPrice, paidRows, paymentsOf, wibDay, type InvoiceLine } from "@/lib/erp/salesInvoice";
import { today } from "@/lib/erp/util";
import { shippedInvoiceIds } from "@/lib/erp/deliveryApproval";
import { invoiceShipping } from "@/lib/erp/invoiceTrips";
import { assignOptions } from "@/lib/ops/assignOptions";
import { AssignProvider } from "@/components/erp/AssignInline";
import { InvoiceShips } from "@/components/erp/InvoiceShips";
import { invoiceStanding } from "@/lib/erp/invoiceStanding";

export const metadata = { title: "Invoice Penjualan" };
export const dynamic = "force-dynamic";

const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;
const pct = (v: number) => `${v.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;

export default async function InvoiceDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; t?: string; ubahTermin?: string }> }) {
  await requireSales();
  const { id } = await params;
  const sp = await searchParams;
  const db = await getDb();
  const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
  if (!inv) notFound();
  // Invoice U-Ditch terpisah dari keuangan IB: dibuka di Anak Perusahaan.
  if (inv.issuer === "ud") redirect(`/anak-usaha/invoice-uditch/${inv.id}`);
  if (inv.issuer === "eib") redirect(`/anak-usaha/invoice-angkutan/${inv.id}`);
  if (inv.issuer === "ibn") redirect(`/anak-usaha/invoice-ibn/${inv.id}`);
  const q = inv.quotationId ? await db.query.quotations.findFirst({ where: eq(schema.quotations.id, inv.quotationId) }) : undefined;
  // Rincian "Kirim ke-n" (surat jalan web + app kirim) dan sisa per barang.
  const [ship, options] = await Promise.all([invoiceShipping(db, [inv]).then((m) => m.get(inv.id)!), assignOptions(db)]);
  const items = inv.items as unknown as InvoiceLine[];
  const canShip = ship.canShip;
  const t = invoiceTotals(items, inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
  const standing = invoiceStanding(inv, t.grandTotal, (await shippedInvoiceIds(db, [inv])).has(inv.id));
  const date = inv.invoiceDate.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
  return (
    <>
      <BackLink href="/akuntansi/dokumen/invoice">Invoice Penjualan</BackLink>
      <PageHead title={inv.number} sub={`${issuerOf(inv.issuer).label} · ${inv.customerName} · ${date} · ${INVOICE_STATUS_LABEL[inv.status] ?? inv.status}`}>
        <PrintLink href={`/akuntansi/cetak/invoice/${inv.id}`} title={`Invoice ${inv.number}`} className="btn btn-blue btn-sm">Preview & cetak</PrintLink>
        <ShareButton href={`/akuntansi/cetak/invoice/${inv.id}`} />
        {canShip && <Link href={`/akuntansi/dokumen/invoice/${inv.id}/kirim`} className="btn btn-blue btn-sm" title="PO, surat jalan & tugas sopir sekaligus (atau diambil tamu / sewa mobil)">{ship.trips.some((t) => !t.batal) ? "Kirim sisa (PO baru)" : "Buat PO & sopir"}</Link>}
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
      {ship.trips.length ? <AssignProvider options={options}><InvoiceShips ship={ship} /></AssignProvider> : <p className="small muted">Belum ada surat jalan. Tekan <b>Buat PO &amp; sopir</b>: PO, surat jalan &amp; tugas sopir jadi sekaligus (sopir boleh dipilih nanti), atau diambil tamu / sewa mobil yang langsung selesai. Stok berkurang saat surat jalan dibuat.</p>}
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
                    <td><PrintLink href={`/akuntansi/cetak/invoice/${inv.id}/termin/${r.no}`} title={`Termin ke-${r.no} ${inv.number}`} className="link-btn" plain>Preview & cetak</PrintLink>{!r.fromDownPayment && <> · <Link href={`?ubahTermin=${r.no}#termin`} className="link-btn">Ubah</Link> · <ActionButton action={deleteInvoiceTermin.bind(null, inv.id, r.no)} label="Hapus" confirmText={`Hapus pengajuan termin ke-${r.no} (${rp(r.amount)})?`} className="link-btn" /></>}</td></tr>;
                })}</tbody>
                <tfoot><tr><td colSpan={3} className="num">Total termin</td><td className="num">{rp(used)}</td><td colSpan={2}>sisa belum diajukan <b>{rp(Math.max(0, t.grandTotal - used))}</b></td></tr></tfoot>
              </table></div>
            )}
            {sp.ok === "termin" && <p className="alert alert-ok">Pengajuan termin ke-{sp.t} tersimpan. <PrintLink href={`/akuntansi/cetak/invoice/${inv.id}/termin/${sp.t}`} title={`Termin ke-${sp.t} ${inv.number}`} className="link-btn" plain>Preview & cetak pengajuan</PrintLink></p>}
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
