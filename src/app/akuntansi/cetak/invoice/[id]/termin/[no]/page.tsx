// Cetak "PENGAJUAN PEMBAYARAN TERMIN KE-N" (A4 tegak, gaya faktur; Utama + Copy) — pemilik 20/12/2026, sama dengan app kirim.
// Rincian termin sampai yang diajukan; pembayaran dihitung per tanggal pengajuan supaya cetak ulang tetap sama.
import { ShareButton } from "@/components/team/ShareButton";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/erp/PrintButton";
import { getDb, schema } from "@/db";
import { requireAnyModule } from "@/lib/auth";
import { signatureUrl } from "@/lib/format";
import { EIB_BANK, invoiceTotals, paymentsOf, type InvoiceLine } from "@/lib/erp/salesInvoice";
import { quotationTerminPlan, terminLabel, terminNumber, terminPercent, terminRows } from "@/lib/erp/termin";
import { terbilang } from "@/lib/erp/util";
import { getSettings } from "@/lib/settings";
import { can, canOpen } from "@/lib/roles";

export const metadata = { title: "Cetak pengajuan termin", robots: { index: false } };
export const dynamic = "force-dynamic";

const PRODUCTS = "Paving Block, Grass Block, Genteng Beton, Batako, U-Ditch, Buis Beton, Kanstin, Dll.";
const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;
const pct = (v: number) => `${v.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
const longDay = (day: string) => new Date(`${day}T12:00:00+07:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
const shortDate = (d: Date | string) => new Date(d).toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Jakarta" });
const title = (s: string) => s.replace(/(^|\s)(\S)/g, (_, a: string, b: string) => a + b.toUpperCase());

export default async function CetakTermin({ params, searchParams }: { params: Promise<{ id: string; no: string }>; searchParams: Promise<{ kop?: string }> }) {
  const me = await requireAnyModule("keuangan", "operasional", "anak");
  const { id, no: noText } = await params;
  const noKop = (await searchParams).kop === "0";
  const db = await getDb();
  const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
  if (!inv) notFound();
  const boleh = can(me.roles, "keuangan") || ((inv.issuer === "ud" || inv.issuer === "ibn") ? can(me.roles, "uditch") : inv.issuer === "eib" ? can(me.roles, "ekspedisi") : canOpen(me.roles, "operasional") || can(me.roles, "jual"));
  if (!boleh) notFound();
  const items = inv.items as unknown as InvoiceLine[];
  const t = invoiceTotals(items, inv.ppnPercent, inv.downPaymentPercent, inv.downPaymentAmount, inv);
  const all = terminRows(inv, t);
  const termin = all.find((r) => r.no === Number(noText));
  if (!termin) notFound();
  const [site, signer, quote] = await Promise.all([
    getSettings(),
    inv.signerId ? db.query.users.findFirst({ where: eq(schema.users.id, inv.signerId) }) : undefined,
    inv.quotationId ? db.query.quotations.findFirst({ where: eq(schema.quotations.id, inv.quotationId) }) : undefined,
  ]);
  const plan = quotationTerminPlan(quote?.terms as { label: string; lines: string }[] | undefined);
  const rows = all.filter((r) => r.no <= termin.no);
  const cutoff = new Date(`${termin.requestedAt}T23:59:59+07:00`).getTime();
  const payments = paymentsOf(inv).filter((p) => new Date(p.paidAt).getTime() <= cutoff).sort((a, b) => new Date(a.paidAt).getTime() - new Date(b.paidAt).getTime());
  const paid = Math.min(t.grandTotal, payments.reduce((s, p) => s + p.amount, 0));
  const reachedOn = (target: number) => { let run = 0; for (const p of payments) { run += p.amount; if (run >= target - 1) return ` (${shortDate(p.paidAt)})`; } return ""; };
  let cumulative = 0;
  const body = rows.map((r) => {
    const before = cumulative; cumulative += r.amount;
    const status = paid >= cumulative - 1 ? `Sudah dibayar${reachedOn(cumulative)}` : paid > before ? `Dibayar ${rp(paid - before)}, kurang ${rp(cumulative - paid)}` : r.no === termin.no ? "Diajukan" : "Belum dibayar";
    return { ...r, status };
  });
  const remaining = Math.max(0, t.grandTotal - cumulative);
  const later = plan.filter((p) => p.no > termin.no);
  const due = Math.max(0, cumulative - paid);
  const label = terminLabel(termin, plan);
  const work = quote?.work || quote?.projectName;
  const eib = inv.issuer === "eib";
  const bankName = eib ? EIB_BANK.name : inv.bankName, bankAccount = eib ? EIB_BANK.account : inv.bankAccount;
  const sig = signatureUrl(signer?.signatureKey);
  const company = inv.issuer === "ibn" ? "CV. ISTANA BANGUN NUSANTARA" : eib ? "EKSPEDISI ISTANA BLOCK" : site.legal_name || site.company_name || "PT. Istana Block Purwakarta";
  const totals: [string, number, boolean][] = [["Nilai Kontrak (Grand Total)", t.grandTotal, false], [`Termin ke-${termin.no} (${pct(terminPercent(termin, t.grandTotal))})`, termin.amount, false], ["Sudah Dibayar", paid, false], ["Jumlah Ditagihkan", due, true], ["Sisa Nilai Kontrak", remaining, false]];
  const page = (copyLabel: string, copy: boolean) => (
    <article key={copyLabel} className={`print-page inv-page${copy ? " inv-copy" : ""}`}>
      {inv.issuer !== "polos" && (
        <header className="sj-kop kop-only">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={inv.issuer === "ibn" ? "/brand/logo-ibn.png" : eib ? "/brand/logo-ekspedisi.png" : "/brand/logo-ib-mark.png"} alt="" />
          <div><b>{company}</b>{(inv.issuer === "ib" || inv.issuer === "ud") && <div>{PRODUCTS}</div>}{site.address && <div>Office : {site.address}</div>}{(site.phone_office || site.phone) && <div>Phone : {[site.phone_office, site.phone || site.whatsapp].filter(Boolean).join(" · ")}</div>}</div>
        </header>
      )}
      <h2 style={{ textAlign: "center", fontSize: "12pt", letterSpacing: 1, margin: "6px 0 2px", textDecoration: "underline" }}>PENGAJUAN PEMBAYARAN TERMIN KE-{termin.no}</h2>
      <div className="ihead">
        <table className="imeta"><tbody>
          <tr><td className="k">No Pengajuan</td><td>:</td><td><b>{terminNumber(inv.number, termin.no)}</b></td></tr>
          <tr><td className="k">No Faktur</td><td>:</td><td>{inv.number} ({shortDate(inv.invoiceDate)})</td></tr>
          {quote && <tr><td className="k">No Penawaran</td><td>:</td><td>{quote.number}</td></tr>}
          {inv.poNumber && <tr><td className="k">No PO</td><td>:</td><td>{inv.poNumber}</td></tr>}
          {work && <tr><td className="k">Pekerjaan</td><td>:</td><td>{work}</td></tr>}
          {quote?.location && <tr><td className="k">Lokasi</td><td>:</td><td>{quote.location}</td></tr>}
        </tbody></table>
        <div className="ibox">
          <div className="ititle">PENGAJUAN : {copyLabel}</div>
          <table className="imeta"><tbody>
            <tr><td className="k">Tanggal</td><td>:</td><td>{longDay(termin.requestedAt)}</td></tr>
            <tr><td className="k">Kepada</td><td>:</td><td>{inv.customerName}</td></tr>
            {inv.customerAddress && <tr><td className="k">Alamat</td><td>:</td><td className="pre">{inv.customerAddress}</td></tr>}
            {inv.customerPhone && <tr><td className="k">No Tlp</td><td>:</td><td>{inv.customerPhone}</td></tr>}
          </tbody></table>
        </div>
      </div>
      <p style={{ fontSize: "9pt", margin: "8px 0 4px", lineHeight: 1.45 }}>Dengan hormat,<br />Bersama ini kami mengajukan pembayaran <b>termin ke-{termin.no}</b> ({label}) sebesar <b>{pct(terminPercent(termin, t.grandTotal))}</b> dari nilai kontrak{work ? <> untuk pekerjaan <b>{work}</b>{quote?.location ? ` di ${quote.location}` : ""}</> : null}, sesuai faktur <b>{inv.number}</b>{quote ? <> dan surat penawaran <b>{quote.number}</b></> : null}, dengan rincian sebagai berikut:</p>
      <table className="iitems">
        <thead><tr><th style={{ width: 52 }}>Termin</th><th>Uraian</th><th style={{ width: 78 }}>Persentase</th><th style={{ width: 120 }}>Jumlah (Rp)</th><th style={{ width: 170 }}>Keterangan</th></tr></thead>
        <tbody>
          {body.map((r) => <tr key={r.no} style={r.no === termin.no ? { fontWeight: "bold" } : undefined}><td className="c">{r.no}</td><td>{terminLabel(r, plan)}{r.note && <div className="iket">{r.note}</div>}</td><td className="c">{pct(terminPercent(r, t.grandTotal))}</td><td className="r">{rp(r.amount)}</td><td>{r.status}</td></tr>)}
          {remaining > 0 && <tr style={{ color: "#555", fontStyle: "italic" }}><td className="c">{later.length ? later.map((p) => p.no).join(", ") : "—"}</td><td>{later.length ? later.map((p) => p.label).join(" · ") : "Sisa pembayaran"}</td><td className="c">{pct(Math.round((remaining / t.grandTotal) * 10000) / 100)}</td><td className="r">{rp(remaining)}</td><td>Belum ditagih</td></tr>}
        </tbody>
      </table>
      <div className="ifoot">
        <div>
          <p style={{ fontSize: "9pt", margin: "0 0 6px", border: "1px dashed currentColor", padding: "4px 6px" }}><b>Terbilang :</b><br /><i>{title(terbilang(due))}</i></p>
          {bankAccount && <div className="iframe"><b>PEMBAYARAN VIA TRANSFER</b><br /><i>{(bankName ?? "").replace(/^BCA\s+A\/N\s+/i, "")}</i><br /><b>{bankName?.match(/^\S+/)?.[0] ?? ""} No. {bankAccount}</b></div>}
        </div>
        <div><div className="itotalwrap"><table className="itotal"><tbody>{totals.map(([l, v, strong]) => <tr key={l} className={strong ? "strong" : ""}><td>{l}</td><td className="r">{rp(v)}</td></tr>)}</tbody></table></div></div>
      </div>
      <p style={{ fontSize: "9pt", margin: "8px 0 0" }}>Demikian pengajuan ini kami sampaikan. Atas perhatian dan kerja samanya kami ucapkan terima kasih.</p>
      <div className="isigns">
        <div><b>Disetujui,</b><span className="isig-space" /><span>(Nama Jelas)</span></div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div><b>Hormat Kami,</b><span className="isig-space">{sig && <img src={sig} alt="" />}</span><span>( {inv.signerName || "…………"} )</span></div>
      </div>
      {(inv.issuer === "ib" || inv.issuer === "ud") && <p className="iiso kop-only">ISO 9001:2015</p>}
    </article>
  );
  const back = eib ? `/anak-usaha/invoice-angkutan/${inv.id}` : inv.issuer === "ud" ? `/anak-usaha/invoice-uditch/${inv.id}` : inv.issuer === "ibn" ? `/anak-usaha/invoice-ibn/${inv.id}` : `/akuntansi/dokumen/invoice/${inv.id}`;
  return (
    <div className={`print-wrap inv-a4${noKop || inv.issuer === "polos" ? " polos" : ""}`} data-kop={inv.issuer === "polos" ? undefined : ""} data-wm={inv.issuer}>
      <style>{"@page { size: A4 portrait; margin: 10mm; }"}</style>
      <div className="print-tools no-print"><a href={back} className="btn btn-ghost btn-sm">← Kembali</a>
        <span className="seg"><a href="?" className={`seg-btn${!noKop ? " is-on" : ""}`}>Dengan kop</a><a href="?kop=0" className={`seg-btn${noKop ? " is-on" : ""}`}>Tanpa kop</a></span>
        <ShareButton />
        <PrintButton label="Cetak / simpan PDF" /></div>
      {page("Utama", false)}
      {page("Copy", true)}
      <p className="no-print small muted" style={{ textAlign: "center" }}>Halaman 1 untuk pelanggan, halaman 2 arsip kantor.</p>
    </div>
  );
}
