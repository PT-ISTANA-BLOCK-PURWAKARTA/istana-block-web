// Hutang Piutang U-Ditch (Anak Perusahaan): piutang = Invoice U-Ditch & IBN yang belum lunas (otomatis dari invoice),
// hutang = dicatat Lina (pemasok, bahan baku tempo, dll.) beserta pembayarannya. Terpisah dari hutang piutang IB.
import Link from "next/link";
import { sql } from "drizzle-orm";
import { DebtForm } from "@/components/erp/anak/UditchDebtForms";
import { Kpis } from "@/components/erp/ui";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { getDb } from "@/db";
import { requireAnak } from "@/lib/auth";
import { discountOf, invoiceTotals, issuerOf, wibDay, type InvoiceLine } from "@/lib/erp/salesInvoice";
import { tgl, today } from "@/lib/erp/util";
import { categoriesFor, categoryLabel, UDITCH_GROUPS } from "@/lib/ops/uditch";
import { can } from "@/lib/roles";

export const metadata = { title: "Hutang Piutang U-Ditch" };
export const dynamic = "force-dynamic";

const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

type DebtRow = { id: string; debt_date: string; supplier: string; description: string; amount: number; due_date: string | null; category: string | null; paid: number; source_key: string | null };
type InvRow = { id: string; number: string; issuer: string; invoice_date: number; customer_name: string; items: string; ppn_percent: number | null; down_payment_percent: number | null; down_payment_amount: number | null; discount_percent: number | null; discount_amount: number | null; paid_amount: number | null };

export default async function HutangPiutangUditch({ searchParams }: { searchParams: Promise<{ tab?: string; baru?: string; lunas?: string }> }) {
  const user = await requireAnak("uditch", "keuangan");
  const canEdit = can(user.roles, "keuangan") || can(user.roles, "uditch");
  const sp = await searchParams;
  const tab = sp.tab === "hutang" ? "hutang" : "piutang";
  const showPaid = sp.lunas === "1";
  const db = await getDb();
  const t = today();
  const [invs, debts] = await Promise.all([
    db.all<InvRow>(sql`select id, number, issuer, invoice_date, customer_name, items, ppn_percent, down_payment_percent, down_payment_amount, discount_percent, discount_amount, paid_amount from ops_sales_invoices where issuer in ('ud', 'ibn') and status <> 'batal' order by invoice_date`),
    db.all<DebtRow>(sql`select d.id, d.debt_date, d.supplier, d.description, d.amount, d.due_date, d.category, d.source_key, coalesce((select sum(p.amount) from ops_uditch_debt_payments p where p.debt_id = d.id), 0) paid from ops_uditch_debts d where d.unit = 'uditch' order by d.debt_date desc, d.created_at desc`),
  ]);
  const piutang = invs.map((r) => {
    const items = (typeof r.items === "string" ? JSON.parse(r.items) : r.items) as InvoiceLine[];
    const total = invoiceTotals(items, r.ppn_percent ?? 0, r.down_payment_percent, r.down_payment_amount, discountOf(r)).grandTotal;
    const date = wibDay(new Date(r.invoice_date * 1000));
    return { ...r, date, total, paid: r.paid_amount ?? 0, sisa: Math.max(0, total - (r.paid_amount ?? 0)) };
  }).filter((r) => r.sisa > 0.5);
  const hutang = debts.map((d) => ({ ...d, sisa: Math.max(0, d.amount - d.paid) }));
  const openDebts = hutang.filter((d) => d.sisa > 0.5);
  const sumPiutang = piutang.reduce((s, r) => s + r.sisa, 0);
  const sumHutang = openDebts.reduce((s, d) => s + d.sisa, 0);
  const overdue = openDebts.filter((d) => d.due_date && d.due_date < t);
  const catOpts = categoriesFor("keluar").map((c) => ({ value: c.code, label: `${c.code} · ${c.label}`, group: UDITCH_GROUPS[c.group as keyof typeof UDITCH_GROUPS] }));
  const shownDebts = showPaid ? hutang : openDebts;
  return (
    <ZahirPage
      title="Hutang Piutang U-Ditch"
      sub="Piutang = Invoice U-Ditch & IBN yang belum lunas (otomatis). Hutang dicatat Lina; pembayarannya keluar dari saldo TF / Cash Lina di Operational U-Ditch."
      hub="/anak-usaha/menu/uditch"
      actions={canEdit && tab === "hutang" ? <Link href="/anak-usaha/hutang-piutang?tab=hutang&baru=1" className="btn btn-blue btn-sm">Hutang baru</Link> : undefined}
    >
      <Kpis items={[
        { label: "Piutang (belum dibayar tamu)", value: rp(sumPiutang), sub: `${piutang.length} invoice`, href: "/anak-usaha/hutang-piutang" },
        { label: "Hutang U-Ditch", value: rp(sumHutang), sub: `${openDebts.length} hutang terbuka`, href: "/anak-usaha/hutang-piutang?tab=hutang", tone: sumHutang > 0 ? "warn" : undefined },
        ...(overdue.length ? [{ label: "Hutang lewat jatuh tempo", value: rp(overdue.reduce((s, d) => s + d.sisa, 0)), sub: `${overdue.length} hutang`, tone: "bad" as const }] : []),
      ]} />
      <nav className="ai-tabs" aria-label="Hutang / piutang">
        <Link href="/anak-usaha/hutang-piutang" className={tab === "piutang" ? "is-active" : ""}>Piutang</Link>
        <Link href="/anak-usaha/hutang-piutang?tab=hutang" className={tab === "hutang" ? "is-active" : ""}>Hutang</Link>
      </nav>

      {tab === "piutang" ? (
        <div className="admin-table">
          <table>
            <thead><tr><th>No. invoice</th><th>Penerbit</th><th>Tanggal</th><th>Tamu</th><th className="num">Total</th><th className="num">Dibayar</th><th className="num">Sisa</th><th className="num">Umur</th></tr></thead>
            <tbody>
              {piutang.length ? piutang.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/anak-usaha/${r.issuer === "ibn" ? "invoice-ibn" : "invoice-uditch"}/${r.id}`}><b>{r.number}</b></Link></td>
                  <td>{r.issuer === "ibn" ? "IBN" : "U-Ditch"}</td>
                  <td>{tgl(r.date)}</td>
                  <td>{r.customer_name}</td>
                  <td className="num">{rp(r.total)}</td>
                  <td className="num">{rp(r.paid)}</td>
                  <td className="num"><b>{rp(r.sisa)}</b></td>
                  <td className="num">{days(r.date, t)} hari</td>
                </tr>
              )) : <tr><td colSpan={8} className="muted">Tidak ada piutang: semua invoice U-Ditch & IBN sudah lunas.</td></tr>}
            </tbody>
            {piutang.length > 0 && <tfoot><tr><td colSpan={6} className="num"><b>Total piutang</b></td><td className="num"><b>{rp(sumPiutang)}</b></td><td /></tr></tfoot>}
          </table>
          <p className="small muted" style={{ padding: "6px 10px" }}>Pembayaran dicatat di halaman invoice-nya ({issuerOf("ud").prefix}… / {issuerOf("ibn").prefix}…) dan otomatis masuk saldo Lina.</p>
        </div>
      ) : (
        <>
          {canEdit && sp.baru && <DebtForm value={{ debtDate: t, supplier: "", description: "", amount: null, dueDate: "", category: "", note: "" }} categories={catOpts} />}
          <p className="small"><Link href={`/anak-usaha/hutang-piutang?tab=hutang${showPaid ? "" : "&lunas=1"}`}>{showPaid ? "Sembunyikan yang lunas" : "Tampilkan juga yang lunas"}</Link></p>
          <div className="admin-table">
            <table>
              <thead><tr><th>Tanggal</th><th>Pemasok / pihak</th><th>Keterangan</th><th>Kategori</th><th>Jatuh tempo</th><th className="num">Hutang</th><th className="num">Dibayar</th><th className="num">Sisa</th></tr></thead>
              <tbody>
                {shownDebts.length ? shownDebts.map((d) => (
                  <tr key={d.id}>
                    <td>{tgl(d.debt_date)}</td>
                    <td><Link href={`/anak-usaha/hutang-piutang/${d.id}`}><b>{d.supplier}</b></Link>{d.source_key?.startsWith("bahan:") && <div className="small muted">dari Bahan Baku IBN</div>}</td>
                    <td>{d.description || "-"}</td>
                    <td className="small">{categoryLabel(d.category)}</td>
                    <td className={d.due_date && d.due_date < t && d.sisa > 0.5 ? "text-bad" : ""}>{d.due_date ? tgl(d.due_date) : "-"}</td>
                    <td className="num">{rp(d.amount)}</td>
                    <td className="num">{rp(d.paid)}</td>
                    <td className="num"><b>{d.sisa > 0.5 ? rp(d.sisa) : "Lunas"}</b></td>
                  </tr>
                )) : <tr><td colSpan={8} className="muted">Belum ada hutang tercatat.{canEdit && <> <Link href="/anak-usaha/hutang-piutang?tab=hutang&baru=1">Catat hutang</Link>.</>}</td></tr>}
              </tbody>
              {openDebts.length > 0 && <tfoot><tr><td colSpan={7} className="num"><b>Total sisa hutang</b></td><td className="num"><b>{rp(sumHutang)}</b></td></tr></tfoot>}
            </table>
          </div>
        </>
      )}
    </ZahirPage>
  );
}
