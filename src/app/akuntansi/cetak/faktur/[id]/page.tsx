// Cetak faktur penjualan (fin_invoices) dengan tampilan sama seperti invoice IB (foto pemilik 01/12/2026): kop PT. Istana Block,
// kotak "FAKTUR : Utama / Copy", tabel biru Banyaknya/Satuan/Nama Barang/Harga/Jumlah, catatan PERHATIAN + VIA TRANSFER,
// Total/Grand Total/Uang Muka/Sisa, tanda tangan Tanda Terima & Hormat Kami (gambar TTD penanda tangan), cap LUNAS bila lunas.
import { KopSwitch } from "@/components/docs/KopSwitch";
import { ShareButton } from "@/components/team/ShareButton";
import { notFound } from "next/navigation";
import { and, asc, eq, gt, lte, ne } from "drizzle-orm";
import { A5Fit } from "@/components/erp/A5Fit";
import { A5Page } from "@/components/erp/A5Page";
import { LunasStamp } from "@/components/erp/LunasStamp";
import { PrintButton } from "@/components/erp/PrintButton";
import { getDb, schema } from "@/db";
import { requireModule } from "@/lib/auth";
import { signatureUrl } from "@/lib/format";
import { BANK_ACCOUNTS } from "@/lib/erp/quotation";
import { INVOICE_NOTE } from "@/lib/erp/salesInvoice";
import { documentSigners } from "@/lib/erp/signers";
import { getFinSettings } from "@/lib/erp/server";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Cetak faktur", robots: { index: false } };
export const dynamic = "force-dynamic";

const PRODUCTS = "Paving Block, Grass Block, Genteng Beton, Batako, U-Ditch, Buis Beton, Kanstin, Dll.";
const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;
const longDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * Surat jalan yang ditagih faktur ini: yang sudah terkirim sampai tanggal faktur dan belum ditagih faktur
 * sebelumnya untuk pesanan yang sama (faktur dibuat dari barang terkirim yang belum difaktur).
 */
async function invoiceDeliveries(db: Awaited<ReturnType<typeof getDb>>, inv: { id: string; orderId: string | null; date: string; number: string }) {
  if (!inv.orderId) return [];
  const others = await db
    .select({ id: schema.invoices.id, date: schema.invoices.date, number: schema.invoices.number })
    .from(schema.invoices)
    .where(and(eq(schema.invoices.orderId, inv.orderId), eq(schema.invoices.void, false), ne(schema.invoices.id, inv.id)));
  const prev = others.filter((o) => o.date < inv.date || (o.date === inv.date && o.number < inv.number)).map((o) => o.date).sort().at(-1);
  const rows = await db
    .select({ number: schema.deliveries.number, date: schema.deliveries.date })
    .from(schema.deliveries)
    .where(and(eq(schema.deliveries.orderId, inv.orderId), eq(schema.deliveries.status, "terkirim"), lte(schema.deliveries.date, inv.date), ...(prev ? [gt(schema.deliveries.date, prev)] : [])))
    .orderBy(asc(schema.deliveries.date), asc(schema.deliveries.number));
  return rows;
}

export default async function CetakFaktur({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ttd?: string; bank?: string }> }) {
  await requireModule("keuangan");
  const { id } = await params;
  const sp = await searchParams;
  const db = await getDb();
  const inv = await db.query.invoices.findFirst({ where: eq(schema.invoices.id, id) });
  if (!inv) notFound();
  const [site, fin, contact, lines, order, deliveries, signers] = await Promise.all([
    getSettings(),
    getFinSettings(db),
    db.query.contacts.findFirst({ where: eq(schema.contacts.id, inv.contactId) }),
    db.select().from(schema.invoiceLines).where(eq(schema.invoiceLines.invoiceId, id)).orderBy(asc(schema.invoiceLines.sort)),
    inv.orderId ? db.query.orders.findFirst({ where: eq(schema.orders.id, inv.orderId) }) : undefined,
    invoiceDeliveries(db, inv),
    documentSigners(db),
  ]);
  // Penanda tangan "Hormat Kami" (tetap memakai gambar TTD): pilihan di atas halaman (?ttd=id), bawaan pembuat faktur bila punya TTD,
  // selain itu penanda tangan pertama yang punya TTD.
  const signerId = Number(sp.ttd) || (signers.find((s) => s.id === inv.createdBy && s.hasSignature) ?? signers.find((s) => s.hasSignature))?.id;
  const signer = signerId ? await db.query.users.findFirst({ where: eq(schema.users.id, signerId) }) : undefined;
  const sig = signatureUrl(signer?.signatureKey);
  // Rekening VIA TRANSFER: pilihan di atas halaman (?bank=index), bawaan BCA A/N Hamad Salim Hilabi seperti contoh faktur.
  const bankIdx = sp.bank !== undefined && BANK_ACCOUNTS[Number(sp.bank)] ? Number(sp.bank) : 1;
  const bank = BANK_ACCOUNTS[bankIdx];
  const company = site.legal_name || site.company_name || "PT. Istana Block Purwakarta";
  const left = inv.total - inv.paid;
  const lunas = inv.total > 0 && left <= 0;
  const totals: [string, number][] = [
    ["Total", inv.subtotal],
    ...(inv.discount > 0 ? [["Diskon", -inv.discount] as [string, number]] : []),
    ...(inv.ongkir > 0 ? [["Ongkos Kirim", inv.ongkir] as [string, number]] : []),
    ...(inv.taxable ? [[`PPN ${inv.taxRate.toLocaleString("id-ID")}%`, inv.tax] as [string, number]] : []),
    ["Grand Total", inv.total],
    ...(inv.paid > 0 && !lunas ? [["Uang Muka", inv.paid] as [string, number], ["Sisa", left] as [string, number]] : []),
  ];
  const note = [inv.note, fin.invoiceNote].filter(Boolean).join("\n");
  const page = (label: string, copy: boolean) => (
    <article key={label} className={`print-page inv-page${copy ? " inv-copy" : ""}`}>
      <header className="sj-kop kop-only">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-ib-mark.png" alt="" />
        <div>
          <b>{company}</b><div>{PRODUCTS}</div>{site.address && <div>Office : {site.address}</div>}{(site.phone_office || site.phone) && <div>Phone : {[site.phone_office, site.phone || site.whatsapp].filter(Boolean).join(" · ")}</div>}
        </div>
      </header>
      <div className="ihead">
        <table className="imeta"><tbody>
          <tr><td className="k">No Faktur</td><td>:</td><td><b>{inv.number}</b></td></tr>
          {order?.customerRef && <tr><td className="k">No PO</td><td>:</td><td>{order.customerRef}</td></tr>}
          {deliveries.length > 0 && <tr><td className="k">Surat Jalan</td><td>:</td><td>{deliveries.map((d) => d.number).join(", ")}</td></tr>}
          {inv.dueDate !== inv.date && <tr><td className="k">Jatuh Tempo</td><td>:</td><td>{longDate(inv.dueDate)}</td></tr>}
        </tbody></table>
        <div className="ibox">
          <div className="ititle">FAKTUR : {label}</div>
          <table className="imeta"><tbody>
            <tr><td className="k">Tanggal</td><td>:</td><td>{longDate(inv.date)}</td></tr>
            <tr><td className="k">Kepada</td><td>:</td><td>{contact?.company || contact?.name}</td></tr>
            {contact?.address && <tr><td className="k">Alamat</td><td>:</td><td className="pre">{contact.address}</td></tr>}
            {contact?.phone && <tr><td className="k">No Tlp</td><td>:</td><td>{contact.phone}</td></tr>}
          </tbody></table>
        </div>
      </div>
      <table className="iitems">
        <thead><tr><th style={{ width: 70 }}>Banyaknya</th><th style={{ width: 60 }}>Satuan</th><th>Nama Barang</th><th style={{ width: 120 }}>Harga Satuan (Rp)</th><th style={{ width: 130 }}>Jumlah (Rp)</th></tr></thead>
        <tbody>
          {lines.map((l) => <tr key={l.id}><td className="c">{Number(l.qty).toLocaleString("id-ID")}</td><td className="c">{l.unit}</td><td>{l.description}</td><td className="r">{rp(l.price)}</td><td className="r">{rp(l.amount)}</td></tr>)}
          {Array.from({ length: Math.max(0, 3 - lines.length) }, (_, i) => <tr key={`e${i}`} className="empty"><td /><td /><td /><td /><td /></tr>)}
        </tbody>
      </table>
      <div className="ifoot">
        <div>
          <p className="inote">CATATAN :</p>
          {note && <p className="itext pre">{note}</p>}
          <div className="iframe"><b>PERHATIAN</b><br /><i>{INVOICE_NOTE}</i></div>
          <div className="iframe"><b>VIA TRANSFER</b><br /><i>{bank.name.replace(/^BCA\s+A\/N\s+/i, "")}</i><br /><b>BCA No. {bank.account}</b></div>
        </div>
        <div>
          <div className="itotalwrap">
            {lunas && <><span className="kop-only"><LunasStamp kind="ib" date={null} uid={`f-${label}`} /></span><div className="istamp polos-only"><b>LUNAS</b></div></>}
            <table className="itotal"><tbody>{totals.map(([l, v]) => <tr key={l} className={l === "Grand Total" || l === "Sisa" ? "strong" : ""}><td>{l}</td><td className="r">{v < 0 ? `(${rp(-v)})` : rp(v)}</td></tr>)}</tbody></table>
          </div>
        </div>
      </div>
      <div className="isigns">
        <div><b>Tanda Terima</b><span className="isig-space" /><span>(Nama Jelas)</span></div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div><b>Hormat Kami,</b><span className="isig-space">{sig && <img src={sig} alt="" />}</span><span>( {signer?.name || "…………"} )</span></div>
      </div>
      <p className="iiso kop-only">ISO 9001:2015</p>
    </article>
  );
  return (
    <div className="print-wrap a5" data-kop="">
      <A5Page /><A5Fit />
      <div className="print-tools no-print">
        <a href={`/akuntansi/penjualan/${inv.id}`} className="btn btn-ghost btn-sm">← Kembali</a>
        <form method="get" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <label className="small">Tanda tangan{" "}
            <select name="ttd" defaultValue={signerId ? String(signerId) : ""}>
              {signers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.hasSignature ? "" : " (belum ada TTD)"}</option>)}
            </select>
          </label>
          <label className="small">Rekening{" "}
            <select name="bank" defaultValue={String(bankIdx)}>
              {BANK_ACCOUNTS.map((b, i) => <option key={b.account} value={i}>{b.name.replace(/^BCA\s+A\/N\s+/i, "")} · {b.account}</option>)}
            </select>
          </label>
          <button className="btn btn-ghost btn-sm">Terapkan</button>
        </form>
        <KopSwitch />
        <ShareButton />
        <PrintButton label="Cetak / simpan PDF" />
      </div>
      {page("Utama", false)}
      {page("Copy", true)}
      <p className="no-print small muted" style={{ textAlign: "center" }}>Halaman 1 untuk pelanggan, halaman 2 arsip kantor.</p>
    </div>
  );
}
