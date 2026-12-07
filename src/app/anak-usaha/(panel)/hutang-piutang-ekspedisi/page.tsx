// Hutang Piutang Ekspedisi (Cepi), seperti Hutang Piutang U-Ditch (keputusan pemilik 30/11/2026):
// - Piutang = invoice angkutan (EIB) yang belum dibayar tamu (otomatis).
// - Hutang = (1) biaya armada tempo yang belum dibayar (otomatis dari Biaya Armada), (2) sisa Pinjaman IB (dari Piutang Cepi),
//   (3) hutang lain dicatat Cepi / Keuangan, termasuk Pinjaman lain yang masuk Dana Cepi. Pembayaran dari Dana Cepi mengurangi saldonya.
import Link from "next/link";
import { sql } from "drizzle-orm";
import { DebtForm } from "@/components/erp/anak/UditchDebtForms";
import { Kpis } from "@/components/erp/ui";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { getDb } from "@/db";
import { requireAnak } from "@/lib/auth";
import { discountOf, invoiceTotals, wibDay, type InvoiceLine } from "@/lib/erp/salesInvoice";
import { tgl, today } from "@/lib/erp/util";
import { can } from "@/lib/roles";
import { saveDebtEkspedisi } from "./actions";

export const metadata = { title: "Hutang Piutang Ekspedisi" };
export const dynamic = "force-dynamic";

const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

type InvRow = { id: string; number: string; invoice_date: number; customer_name: string; route: string | null; items: string; ppn_percent: number | null; down_payment_percent: number | null; down_payment_amount: number | null; discount_percent: number | null; discount_amount: number | null; paid_amount: number | null };
type Tempo = { id: string; entry_date: string; vehicle_label: string | null; item: string; shop: string | null; due_date: string | null; total: number };
type DebtRow = { id: string; debt_date: string; supplier: string; description: string; amount: number; due_date: string | null; source_key: string | null; paid: number };

export default async function HutangPiutangEkspedisi({ searchParams }: { searchParams: Promise<{ tab?: string; baru?: string; lunas?: string }> }) {
  const user = await requireAnak("ekspedisi", "keuangan");
  const canEdit = can(user.roles, "keuangan") || can(user.roles, "ekspedisi");
  const sp = await searchParams;
  const tab = sp.tab === "hutang" ? "hutang" : "piutang";
  const showPaid = sp.lunas === "1";
  const t = today();
  const db = await getDb();
  const [invs, tempos, loan, debts] = await Promise.all([
    db.all<InvRow>(sql`select id, number, invoice_date, customer_name, route, items, ppn_percent, down_payment_percent, down_payment_amount, discount_percent, discount_amount, paid_amount from ops_sales_invoices where issuer = 'eib' and status <> 'batal' order by invoice_date`),
    db.all<Tempo>(sql`select id, entry_date, vehicle_label, item, shop, due_date, total from ops_fleet_expenses
      where lower(coalesce(payment, '')) like '%tempo%' and tempo_paid_at is null and kind not in ('sewa', 'pendapatan')
        and coalesce(approval_status, '') not in ('ditolak') order by coalesce(due_date, entry_date)`),
    db.get<{ pinjam: number; bayar: number }>(sql`select coalesce(sum(case when kind = 'pinjam' then amount else 0 end), 0) pinjam, coalesce(sum(case when kind = 'bayar' then amount else 0 end), 0) bayar from ops_cepi_loans`),
    db.all<DebtRow>(sql`select d.id, d.debt_date, d.supplier, d.description, d.amount, d.due_date, d.source_key, coalesce((select sum(p.amount) from ops_uditch_debt_payments p where p.debt_id = d.id), 0) paid from ops_uditch_debts d where d.unit = 'ekspedisi' order by d.debt_date desc, d.created_at desc`),
  ]);
  const piutang = invs.map((r) => {
    const items = (typeof r.items === "string" ? JSON.parse(r.items) : r.items) as InvoiceLine[];
    const total = invoiceTotals(items, r.ppn_percent ?? 0, r.down_payment_percent, r.down_payment_amount, discountOf(r)).grandTotal;
    const date = wibDay(new Date(r.invoice_date * 1000));
    return { ...r, date, total, paid: r.paid_amount ?? 0, sisa: Math.max(0, total - (r.paid_amount ?? 0)) };
  }).filter((r) => r.sisa > 0.5);
  const sumPiutang = piutang.reduce((s, r) => s + r.sisa, 0);
  const sumTempo = tempos.reduce((s, r) => s + r.total, 0);
  const sisaPinjamIb = Math.max(0, (loan?.pinjam ?? 0) - (loan?.bayar ?? 0));
  const hutang = debts.map((d) => ({ ...d, sisa: Math.max(0, d.amount - d.paid) }));
  const openDebts = hutang.filter((d) => d.sisa > 0.5);
  const sumLain = openDebts.reduce((s, d) => s + d.sisa, 0);
  const shownDebts = showPaid ? hutang : openDebts;
  return (
    <ZahirPage
      title="Hutang Piutang Ekspedisi"
      sub="Piutang = invoice angkutan belum dibayar (otomatis). Hutang = biaya armada tempo, sisa Pinjaman IB, dan hutang lain yang dicatat Cepi / Keuangan."
      hub="/anak-usaha/menu/ekspedisi"
      actions={canEdit && tab === "hutang" ? <Link href="/anak-usaha/hutang-piutang-ekspedisi?tab=hutang&baru=1" className="btn btn-blue btn-sm">Hutang baru</Link> : undefined}
    >
      <Kpis items={[
        { label: "Piutang (invoice angkutan)", value: rp(sumPiutang), sub: `${piutang.length} invoice`, href: "/anak-usaha/hutang-piutang-ekspedisi" },
        { label: "Hutang Ekspedisi", value: rp(sumTempo + sisaPinjamIb + sumLain), sub: `tempo ${rp(sumTempo)} · Pinjaman IB ${rp(sisaPinjamIb)} · lain ${rp(sumLain)}`, href: "/anak-usaha/hutang-piutang-ekspedisi?tab=hutang", tone: sumTempo + sisaPinjamIb + sumLain > 0 ? "warn" : undefined },
      ]} />
      <nav className="ai-tabs" aria-label="Hutang / piutang">
        <Link href="/anak-usaha/hutang-piutang-ekspedisi" className={tab === "piutang" ? "is-active" : ""}>Piutang</Link>
        <Link href="/anak-usaha/hutang-piutang-ekspedisi?tab=hutang" className={tab === "hutang" ? "is-active" : ""}>Hutang</Link>
      </nav>

      {tab === "piutang" ? (
        <div className="admin-table">
          <table>
            <thead><tr><th>No. invoice</th><th>Tanggal</th><th>Tamu</th><th>Rute</th><th className="num">Total</th><th className="num">Dibayar</th><th className="num">Sisa</th><th className="num">Umur</th></tr></thead>
            <tbody>
              {piutang.length ? piutang.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/anak-usaha/invoice-angkutan/${r.id}`}><b>{r.number}</b></Link></td>
                  <td>{tgl(r.date)}</td>
                  <td>{r.customer_name}</td>
                  <td className="small">{r.route || "-"}</td>
                  <td className="num">{rp(r.total)}</td>
                  <td className="num">{rp(r.paid)}</td>
                  <td className="num"><b>{rp(r.sisa)}</b></td>
                  <td className="num">{days(r.date, t)} hari</td>
                </tr>
              )) : <tr><td colSpan={8} className="muted">Tidak ada piutang: semua invoice angkutan sudah lunas.</td></tr>}
            </tbody>
            {piutang.length > 0 && <tfoot><tr><td colSpan={6} className="num"><b>Total piutang</b></td><td className="num"><b>{rp(sumPiutang)}</b></td><td /></tr></tfoot>}
          </table>
        </div>
      ) : (
        <>
          {canEdit && sp.baru && <DebtForm action={saveDebtEkspedisi} value={{ debtDate: t, supplier: "", description: "", amount: null, dueDate: "", category: "", note: "" }} />}

          <h2 className="form-sub">Hutang lain (dicatat Cepi / Keuangan)</h2>
          <p className="small"><Link href={`/anak-usaha/hutang-piutang-ekspedisi?tab=hutang${showPaid ? "" : "&lunas=1"}`}>{showPaid ? "Sembunyikan yang lunas" : "Tampilkan juga yang lunas"}</Link></p>
          <div className="admin-table">
            <table>
              <thead><tr><th>Tanggal</th><th>Pihak</th><th>Keterangan</th><th>Jatuh tempo</th><th className="num">Hutang</th><th className="num">Dibayar</th><th className="num">Sisa</th></tr></thead>
              <tbody>
                {shownDebts.length ? shownDebts.map((d) => (
                  <tr key={d.id}>
                    <td>{tgl(d.debt_date)}</td>
                    <td><Link href={`/anak-usaha/hutang-piutang-ekspedisi/${d.id}`}><b>{d.supplier}</b></Link>{d.source_key?.startsWith("danacepi:") && <div className="small muted">Pinjaman lain · masuk Dana Cepi</div>}</td>
                    <td>{d.description || "-"}</td>
                    <td className={d.due_date && d.due_date < t && d.sisa > 0.5 ? "text-bad" : ""}>{d.due_date ? tgl(d.due_date) : "-"}</td>
                    <td className="num">{rp(d.amount)}</td>
                    <td className="num">{rp(d.paid)}</td>
                    <td className="num"><b>{d.sisa > 0.5 ? rp(d.sisa) : "Lunas"}</b></td>
                  </tr>
                )) : <tr><td colSpan={7} className="muted">Belum ada hutang lain.{canEdit && <> <Link href="/anak-usaha/hutang-piutang-ekspedisi?tab=hutang&baru=1">Catat hutang</Link>.</>}</td></tr>}
              </tbody>
            </table>
          </div>

          <h2 className="form-sub">Pinjaman IB</h2>
          <p className="small">Sisa pinjaman Cepi ke Istana Block: <b>{rp(sisaPinjamIb)}</b> (pinjam {rp(loan?.pinjam ?? 0)} · dibayar {rp(loan?.bayar ?? 0)}) — rincian & cicilan di <Link href="/anak-usaha/piutang-cepi">Piutang Cepi</Link>.</p>

          <h2 className="form-sub">Biaya armada tempo belum dibayar</h2>
          <div className="admin-table">
            <table>
              <thead><tr><th>Tanggal</th><th>Mobil</th><th>Keperluan</th><th>Toko / bengkel</th><th>Jatuh tempo</th><th className="num">Total</th></tr></thead>
              <tbody>
                {tempos.length ? tempos.map((e) => (
                  <tr key={e.id}>
                    <td>{tgl(e.entry_date)}</td>
                    <td>{e.vehicle_label || "-"}</td>
                    <td>{e.item || "-"}</td>
                    <td>{e.shop || "-"}</td>
                    <td className={e.due_date && e.due_date < t ? "text-bad" : ""}>{e.due_date ? tgl(e.due_date) : "-"}</td>
                    <td className="num">{rp(e.total)}</td>
                  </tr>
                )) : <tr><td colSpan={6} className="muted">Tidak ada biaya armada tempo yang belum dibayar.</td></tr>}
              </tbody>
              {tempos.length > 0 && <tfoot><tr><td colSpan={5} className="num"><b>Total tempo</b></td><td className="num"><b>{rp(sumTempo)}</b></td></tr></tfoot>}
            </table>
          </div>
          <p className="small muted">Pelunasan tempo dicatat di <Link href="/anak-usaha/biaya-armada">Biaya Armada</Link> seperti biasa.</p>
        </>
      )}
    </ZahirPage>
  );
}
