import { ShareButton } from "@/components/team/ShareButton";
import { InvoiceSubTabs } from "@/components/erp/InvoiceSubTabs";
// Invoice penjualan (Keuangan): daftar per rentang tanggal (DD/MM/YYYY) + cari + status + penerbit. Dibuat hanya di Keuangan; Operasional melihat saja.
// Invoice U-Ditch (PT. Istana Block · U-Ditch, IN-UD-…) terpisah dari keuangan IB → hanya di Anak Perusahaan › Invoice U-Ditch.
import Link from "next/link";
import { and, desc, eq, gte, like, lt, notInArray, or } from "drizzle-orm";
import { PageHead } from "@/components/erp/ui";
import { ActionButton } from "@/components/erp/ActionButton";
import { resyncInvoiceLedger } from "@/app/akuntansi/actions/documents";
import { getDb, schema } from "@/db";
import { TanggalInput } from "@/components/erp/TanggalInput";
import { dateBounds, dateRange } from "@/lib/erp/dateFilter";
import { requireSales } from "@/lib/auth";
import { InvoiceStatusMenu } from "@/components/erp/InvoiceStatusMenu";
import { INVOICE_ISSUERS, INVOICE_STATUS_LABEL, invoiceTotals, PAYMENT_METHODS, type InvoiceLine } from "@/lib/erp/salesInvoice";
import { today } from "@/lib/erp/util";
import { shipmentsByOrder, shippedInvoiceIds } from "@/lib/erp/deliveryApproval";
import { invoiceStanding } from "@/lib/erp/invoiceStanding";
import { DELIVERY_MODE_LABEL, deliveryModeOf } from "@/lib/erp/deliveryMode";
import { isServiceName } from "@/lib/erp/services";
import { STATUS_LABEL } from "@/components/ops/delivery/status";
import type { DeliveryStatus } from "@/db/erp";
import { can } from "@/lib/roles";

export const metadata = { title: "Invoice Penjualan" };
export const dynamic = "force-dynamic";

const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;
const tanggal = (d: Date) => d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

export default async function DaftarInvoice({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; penerbit?: string; tagihan?: string; bulan?: string; dari?: string; sampai?: string }> }) {
  const me = await requireSales();
  const sp = await searchParams;
  const db = await getDb();
  const term = sp.q?.trim();
  const { dari, sampai } = dateRange(sp);
  const { from, to } = dateBounds({ dari, sampai });
  const all = await db.select().from(schema.salesInvoices).where(and(
    term ? or(like(schema.salesInvoices.number, `%${term}%`), like(schema.salesInvoices.customerName, `%${term}%`), like(schema.salesInvoices.poNumber, `%${term}%`), like(schema.salesInvoices.customerPhone, `%${term}%`)) : undefined,
    from ? gte(schema.salesInvoices.invoiceDate, from) : undefined, to ? lt(schema.salesInvoices.invoiceDate, to) : undefined,
    // Anak perusahaan (U-Ditch "ud", angkutan Ekspedisi "eib") terpisah dari keuangan utama IB.
    notInArray(schema.salesInvoices.issuer, ["ud", "eib", "ibn"]),
    sp.penerbit ? eq(schema.salesInvoices.issuer, sp.penerbit) : undefined,
  )).orderBy(desc(schema.salesInvoices.invoiceDate), desc(schema.salesInvoices.seq)).limit(1000);
  // "Jadi" = sudah DP / dibayar atau barang sudah dikirim; piutang = dikirim tetapi belum lunas (pemilik 26/12/2026).
  const [shipped, kirim] = await Promise.all([shippedInvoiceIds(db, all), shipmentsByOrder(db, all.map((r) => r.orderId))]);
  const rows = (sp.status ? all.filter((r) => r.status === sp.status) : all).map((r) => {
    const t = invoiceTotals(r.items as unknown as InvoiceLine[], r.ppnPercent, r.downPaymentPercent, r.downPaymentAmount, r);
    // "Buat PO & sopir" langsung dari daftar (sama dengan app kirim): selama masih ada barang yang belum dibuatkan surat jalan.
    // Invoice yang barangnya sudah dikirim di luar PO web (app kirim, surat jalan manual, DO) tidak ditawari, supaya stok tidak terpotong dua kali.
    const goods = (r.items as unknown as InvoiceLine[]).some((it) => !isServiceName(it.name) && (Number(it.quantity) || 0) > 0);
    const canShip = r.status !== "batal" && goods && (r.orderId ? kirim.open.has(r.orderId) : !shipped.has(r.id));
    return { ...r, t, canShip, ships: (r.orderId && kirim.ships.get(r.orderId)) || [], st: invoiceStanding(r, t.grandTotal, shipped.has(r.id)) };
  }).filter((r) => !sp.tagihan || (sp.tagihan === "piutang" ? r.st.receivable > 0 : r.st.state === sp.tagihan));
  const calon = rows.filter((r) => r.st.state === "calon");
  const piutang = rows.filter((r) => r.st.receivable > 0);
  const sum = rows.filter((r) => r.st.state === "jadi").reduce((a, r) => ({ grand: a.grand + r.t.grandTotal, paid: a.paid + (r.paidAmount ?? 0) }), { grand: 0, paid: 0 });
  return (
    <>
      <PageHead title="Invoice Penjualan" sub="Nomor otomatis melanjutkan IN-IB-0001256 · bisa diisi dari surat penawaran · cetak Utama + Copy · invoice IN-IB sejak 1/12/2026 otomatis masuk buku besar (faktur & penerimaan)">
        <Link href="/akuntansi/dokumen/invoice/baru" className="btn btn-blue btn-sm">+ Invoice baru</Link>
        {can(me.roles, "keuangan") && <ActionButton action={resyncInvoiceLedger} label="Bukukan ulang (sejak 1/12)" confirmText="Samakan buku besar dengan semua invoice IN-IB sejak 1 Desember 2026? Faktur & penerimaan otomatis dibuat ulang." className="btn btn-ghost btn-sm" />}
      </PageHead>
      <InvoiceSubTabs active="invoice" />
      <form className="filter-bar" method="get">
        <input name="q" defaultValue={sp.q} placeholder="Cari nomor, pelanggan, no. PO, telp" aria-label="Cari" />
        <TanggalInput name="dari" defaultValue={dari} label="Dari tanggal" /><span className="tgl-sep">s.d.</span><TanggalInput name="sampai" defaultValue={sampai} label="Sampai tanggal" />
        <select name="penerbit" defaultValue={sp.penerbit ?? ""} aria-label="Penerbit"><option value="">Semua penerbit</option>{INVOICE_ISSUERS.filter((i) => i.key !== "ud" && i.key !== "eib" && i.key !== "ibn").map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}</select>
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Semua status</option>{Object.entries(INVOICE_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select name="tagihan" defaultValue={sp.tagihan ?? ""} aria-label="Tagihan"><option value="">Semua tagihan</option><option value="jadi">Sudah jadi</option><option value="piutang">Piutang</option><option value="calon">Belum jadi</option></select>
        <button className="btn btn-ghost btn-sm">Tampilkan</button>
      </form>
      <div className="kpis">
        <div className="kpi"><span>Invoice</span><b>{rows.length}</b></div>
        <div className="kpi"><span>Nilai invoice jadi (sudah DP / dikirim)</span><b>{rp(sum.grand)}</b></div>
        <div className="kpi"><span>Sudah dibayar</span><b>{rp(sum.paid)}</b></div>
        <div className="kpi"><span>Belum dibayar</span><b>{rp(sum.grand - sum.paid)}</b></div>
        <div className="kpi"><span>Piutang — sudah dikirim, belum lunas ({piutang.length})</span><b>{rp(piutang.reduce((a, r) => a + r.st.receivable, 0))}</b></div>
        <div className="kpi"><span>Belum jadi — belum DP &amp; belum dikirim ({calon.length})</span><b>{rp(calon.reduce((a, r) => a + r.t.grandTotal, 0))}</b></div>
      </div>
      <div className="admin-table">
        <table>
          <thead><tr><th>Nomor</th><th>Tanggal</th><th>Kepada</th><th>No. PO</th><th className="num">Grand total</th><th className="num">Dibayar</th><th className="num">Sisa</th><th>Status</th><th>Pengiriman</th><th>Invoice</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/akuntansi/dokumen/invoice/${r.id}`}><b>{r.number}</b></Link></td>
                <td>{tanggal(r.invoiceDate)}</td>
                <td><Link href={`/akuntansi/dokumen/invoice/${r.id}`}>{r.customerName}</Link></td>
                <td>{r.poNumber || "-"}</td>
                <td className="num">{rp(r.t.grandTotal)}</td>
                <td className="num">{r.paidAmount ? rp(r.paidAmount) : "-"}</td>
                <td className="num">{r.status === "batal" ? "-" : rp(Math.max(0, r.t.grandTotal - (r.paidAmount ?? 0)))}</td>
                <td><InvoiceStatusMenu id={r.id} number={r.number} status={r.status} grandTotal={r.t.grandTotal} paid={r.paidAmount ?? 0} methods={PAYMENT_METHODS} today={today()} canEdit />{r.st.receivable > 0 ? <span className="inv-tag inv-tag-piutang">Piutang</span> : r.st.state === "calon" ? <span className="inv-tag">Belum jadi</span> : null}</td>
                <td className="small inv-kirim">
                  {r.ships.map((s, i) => <div key={s.id} className={s.status === "batal" ? "is-batal" : ""}>Kirim ke-{i + 1} · <Link href={`/akuntansi/dokumen/surat-jalan/${s.id}`}>{s.number}</Link> · {deliveryModeOf(s.note) !== "kirim" ? DELIVERY_MODE_LABEL[deliveryModeOf(s.note)] : s.driver ?? "sopir belum dipilih"} · {STATUS_LABEL[s.status as DeliveryStatus] ?? s.status}</div>)}
                  {!r.orderId && r.orderPoNumber && <div className="muted">PO {r.orderPoNumber} (app kirim)</div>}
                  {r.canShip && <Link href={`/akuntansi/dokumen/invoice/${r.id}/kirim`} className="btn btn-blue btn-sm">Buat PO &amp; sopir</Link>}
                </td>
                <td><Link href={`/akuntansi/cetak/invoice/${r.id}`} target="_blank" className="btn btn-ghost btn-sm">Lihat</Link> <ShareButton href={`/akuntansi/cetak/invoice/${r.id}`} /></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={10} className="muted">Belum ada invoice.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
