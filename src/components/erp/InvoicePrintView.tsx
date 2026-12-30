// Isi cetak faktur invoice (dipakai halaman cetak invoice & cetak tagihan DO, 22/12/2026).
import { ShareButton } from "@/components/team/ShareButton";
import { A5Page } from "@/components/erp/A5Page";
import { A5Fit } from "@/components/erp/A5Fit";
import { LunasStamp, stampKindOf } from "@/components/erp/LunasStamp";
import { PrintButton } from "@/components/erp/PrintButton";
import type { schema } from "@/db";
import { signatureUrl } from "@/lib/format";
import { EIB_BANK, INVOICE_NOTE, invoiceTotals, issuerOf, lineAmount, netUnitPrice, paidRows, type InvoiceLine } from "@/lib/erp/salesInvoice";
import type { getSettings } from "@/lib/settings";

const PRODUCTS = "Paving Block, Grass Block, Genteng Beton, Batako, U-Ditch, Buis Beton, Kanstin, Dll.";
const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;
const pct = (v: number) => `${v.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
const longDate = (d: Date) => d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

export type PrintableInvoice = typeof schema.salesInvoices.$inferSelect;

export function InvoicePrintView({ inv, site, signer, a4, noKop, qs, dari, backHref }: { inv: PrintableInvoice; site: Awaited<ReturnType<typeof getSettings>>; signer?: { signatureKey?: string | null } | null; a4: boolean; noKop: boolean; qs: (o: { kertas?: boolean; kop?: boolean }) => string; dari?: string; backHref?: string }) {
  const items = inv.items as unknown as InvoiceLine[];
  const t = invoiceTotals(items, inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
  // Kolom Diskon hanya bila ada barang yang diberi diskon.
  const disc = items.some((it) => it.discount || it.discountAmount);
  const issuer = issuerOf(inv.issuer);
  const eib = inv.issuer === "eib";
  const cars = eib && items.some((i) => i.plateNumber || i.driverName);
  const cargo = eib && items.some((i) => i.cargo);
  const bankName = eib ? EIB_BANK.name : inv.bankName, bankAccount = eib ? EIB_BANK.account : inv.bankAccount;
  const sig = signatureUrl(signer?.signatureKey);
  const totals: [string, number][] = [...(t.discount ? [["Subtotal", t.subtotal] as [string, number], [inv.discountAmount || !inv.discountPercent ? "Diskon" : `Diskon ${pct(inv.discountPercent)}`, -t.discount] as [string, number]] : []), ["Total", t.total], ...(inv.ppnPercent ? [[`PPN ${pct(inv.ppnPercent)}`, t.ppn] as [string, number]] : []), ["Grand Total", t.grandTotal],
    ...paidRows(inv, t)];
  const back = backHref ?? (dari === "ops" ? "/operasional/pesanan" : eib ? `/anak-usaha/invoice-angkutan/${inv.id}` : inv.issuer === "ud" ? `/anak-usaha/invoice-uditch/${inv.id}` : inv.issuer === "ibn" ? `/anak-usaha/invoice-ibn/${inv.id}` : `/akuntansi/dokumen/invoice/${inv.id}`);
  const company = inv.issuer === "ibn" ? "CV. ISTANA BANGUN NUSANTARA" : eib ? "EKSPEDISI ISTANA BLOCK" : site.legal_name || site.company_name || "PT. Istana Block Purwakarta";
  // Cap LUNAS bulat (IB / U-Ditch / IBN) dengan tanggal dilunasi; invoice angkutan tetap cap kotak.
  const stampKind = stampKindOf(inv.issuer);
  const paidDay = inv.paidAt ? inv.paidAt.toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Jakarta" }) : null;
  const page = (label: string, copy: boolean) => (
    <article key={label} className={`print-page inv-page${copy ? " inv-copy" : ""}`}>
      {inv.issuer !== "polos" && (
        <header className="sj-kop kop-only">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={inv.issuer === "ibn" ? "/brand/logo-ibn.png" : eib ? "/brand/logo-ekspedisi.png" : "/brand/logo-ib-mark.png"} alt="" />
          <div>
            <b>{company}</b>{(inv.issuer === "ib" || inv.issuer === "ud") && <div>{PRODUCTS}</div>}{site.address && <div>Office : {site.address}</div>}{(site.phone_office || site.phone) && <div>Phone : {[site.phone_office, site.phone || site.whatsapp].filter(Boolean).join(" · ")}</div>}
          </div>
        </header>
      )}
      <div className="ihead">
        <table className="imeta"><tbody>
          <tr><td className="k">No Faktur</td><td>:</td><td><b>{inv.number}</b></td></tr>
          {inv.poNumber && <tr><td className="k">No PO</td><td>:</td><td>{inv.poNumber}</td></tr>}
          {inv.driverName && <tr><td className="k">Sopir</td><td>:</td><td>{inv.driverName}</td></tr>}
          {inv.plate && <tr><td className="k">No Polisi</td><td>:</td><td>{inv.plate}</td></tr>}
          {inv.route && <tr><td className="k">Rute</td><td>:</td><td>{inv.route}</td></tr>}
        </tbody></table>
        <div className="ibox">
          <div className="ititle">{inv.issuer === "ud" ? "INVOICE U-DITCH" : "FAKTUR"} : {label}</div>
          <table className="imeta"><tbody>
            <tr><td className="k">Tanggal</td><td>:</td><td>{longDate(inv.invoiceDate)}</td></tr>
            <tr><td className="k">Kepada</td><td>:</td><td>{inv.customerName}</td></tr>
            {inv.customerAddress && <tr><td className="k">Alamat</td><td>:</td><td className="pre">{inv.customerAddress}</td></tr>}
            {inv.customerPhone && <tr><td className="k">No Tlp</td><td>:</td><td>{inv.customerPhone}</td></tr>}
          </tbody></table>
        </div>
      </div>
      <table className="iitems">
        <thead><tr><th style={{ width: disc ? 58 : 70 }}>Banyaknya</th><th style={{ width: disc ? 48 : 60 }}>Satuan</th>{cars && <th style={{ width: 130 }}>Mobil / Sopir</th>}<th>{eib ? "Uraian Jasa" : "Nama Barang"}</th>{cargo && <th style={{ width: 150 }}>Barang Dibawa / Qty</th>}<th style={{ width: disc ? 92 : 120 }}>Harga Satuan (Rp)</th>{disc && <><th style={{ width: 78 }}>Diskon / Satuan</th><th style={{ width: 92 }}>Harga Setelah Diskon</th></>}<th style={{ width: disc ? 108 : 130 }}>Jumlah (Rp)</th></tr></thead>
        <tbody>
          {items.map((it, i) => <tr key={i}><td className="c">{Number(it.quantity).toLocaleString("id-ID")}</td><td className="c">{it.unit}</td>{cars && <td>{[it.plateNumber, it.driverName].filter(Boolean).join(" · ")}</td>}<td>{it.name}{it.keterangan && <div className="iket">{it.keterangan}</div>}</td>{cargo && <td>{it.cargo ?? ""}</td>}<td className="r">{rp(it.price)}</td>{disc && <><td className="r">{it.discount ? pct(it.discount) : it.discountAmount ? rp(it.discountAmount) : ""}</td><td className="r">{it.discount || it.discountAmount ? rp(Math.round(netUnitPrice(it))) : ""}</td></>}<td className="r">{rp(Math.round(lineAmount(it)))}</td></tr>)}
          {Array.from({ length: Math.max(0, 3 - items.length) }, (_, i) => <tr key={`e${i}`} className="empty"><td /><td />{cars && <td />}<td />{cargo && <td />}<td />{disc && <><td /><td /></>}<td /></tr>)}
        </tbody>
      </table>
      <div className="ifoot">
        <div>
          <p className="inote">CATATAN :</p>
          {inv.note && <p className="itext pre">{inv.note}</p>}
          {!eib && <div className="iframe"><b>PERHATIAN</b><br /><i>{INVOICE_NOTE}</i></div>}
          {bankAccount && <div className="iframe"><b>VIA TRANSFER</b><br /><i>{(bankName ?? "").replace(/^BCA\s+A\/N\s+/i, "")}</i><br /><b>{bankName?.match(/^\S+/)?.[0] ?? ""} No. {bankAccount}</b></div>}
        </div>
        <div>
        <div className="itotalwrap">
          {/* Cap bulat berlogo hanya bila dicetak dengan kop; tanpa kop → cap kotak biasa (pemilik 20/12/2026). */}
          {inv.status === "lunas" && <>{stampKind && <span className="kop-only"><LunasStamp kind={stampKind} date={paidDay} uid={label} /></span>}<div className={`istamp${stampKind ? " polos-only" : ""}`}><b>LUNAS</b>{paidDay && <small>{paidDay}</small>}</div></>}
          <table className="itotal"><tbody>{totals.map(([l, v]) => <tr key={l} className={l === "Grand Total" || l === "Sisa" ? "strong" : ""}><td>{l}</td><td className="r">{v < 0 ? `-${rp(-v)}` : rp(v)}</td></tr>)}</tbody></table>
        </div>
        </div>
      </div>
      {/* Tanda tangan seperti faktur lama (foto pemilik 30/11): tanpa kotak — Tanda Terima (nama tamu ditulis sendiri) dan Hormat Kami (PIC / salesman). */}
      <div className="isigns">
        <div><b>Tanda Terima</b><span className="isig-space" /><span>(Nama Jelas)</span></div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div><b>Hormat Kami,</b><span className="isig-space">{sig && <img src={sig} alt="" />}</span><span>( {inv.signerName || "…………"} )</span></div>
      </div>
      {(inv.issuer === "ib" || inv.issuer === "ud") && <p className="iiso kop-only">ISO 9001:2015</p>}
    </article>
  );
  return (
    <div className={`print-wrap${a4 ? " inv-a4" : " a5"}${noKop || inv.issuer === "polos" ? " polos" : ""}`} data-kop={inv.issuer === "polos" ? undefined : ""} data-wm={inv.issuer}>
      {a4 ? <style>{"@page { size: A4 portrait; margin: 10mm; }"}</style> : <><A5Page /><A5Fit /></>}
      <div className="print-tools no-print"><a href={back} className="btn btn-ghost btn-sm">← Kembali</a>
        <span className="seg">{([[false, "Setengah A4 (A5)"], [true, "A4 penuh"]] as const).map(([v, l]) => <a key={l} href={qs({ kertas: v })} className={`seg-btn${a4 === v ? " is-on" : ""}`}>{l}</a>)}</span>
        <span className="seg"><a href={qs({ kop: true })} className={`seg-btn${!noKop ? " is-on" : ""}`}>Dengan kop</a><a href={qs({ kop: false })} className={`seg-btn${noKop ? " is-on" : ""}`}>Tanpa kop</a></span>
        <ShareButton href={["ud", "ibn", "eib"].includes(inv.issuer) && !backHref ? back : undefined} />
        <PrintButton label="Cetak / simpan PDF" /></div>
      {page("Utama", false)}
      {page("Copy", true)}
      <p className="no-print small muted" style={{ textAlign: "center" }}>{issuer.label} · halaman 1 untuk pelanggan, halaman 2 arsip kantor.</p>
    </div>
  );
}
