// Detail hutang U-Ditch: data hutang (ubah), riwayat pembayaran (tiap baris = uang keluar di Operational U-Ditch), catat bayar.
import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { ActionButton } from "@/components/erp/ActionButton";
import { DebtForm, DebtPayForm } from "@/components/erp/anak/UditchDebtForms";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { getDb } from "@/db";
import { requireAnak } from "@/lib/auth";
import { tgl, today } from "@/lib/erp/util";
import { ACCOUNT_BY_KEY, categoriesFor, categoryLabel, UDITCH_GROUPS, type UditchAccount } from "@/lib/ops/uditch";
import { can } from "@/lib/roles";
import { deleteDebt, deleteDebtPayment } from "../actions";

export const metadata = { title: "Hutang U-Ditch" };
export const dynamic = "force-dynamic";

const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;

export default async function HutangUditch({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; ubah?: string }> }) {
  const user = await requireAnak("uditch", "keuangan");
  const canEdit = can(user.roles, "keuangan") || can(user.roles, "uditch");
  const { id } = await params;
  const sp = await searchParams;
  const db = await getDb();
  const d = await db.get<{ id: string; debt_date: string; supplier: string; description: string; amount: number; due_date: string | null; category: string | null; note: string; source_key: string | null; created_by_name: string | null }>(
    sql`select id, debt_date, supplier, description, amount, due_date, category, note, source_key, created_by_name from ops_uditch_debts where id = ${id}`,
  );
  if (!d) notFound();
  const pays = await db.all<{ id: string; pay_date: string; amount: number; account: string; note: string; created_by_name: string | null }>(
    sql`select id, pay_date, amount, account, note, created_by_name from ops_uditch_debt_payments where debt_id = ${id} order by pay_date, created_at`,
  );
  const paid = pays.reduce((s, p) => s + p.amount, 0);
  const sisa = Math.max(0, d.amount - paid);
  const fromMaterial = d.source_key?.startsWith("bahan:");
  const catOpts = categoriesFor("keluar").map((c) => ({ value: c.code, label: `${c.code} · ${c.label}`, group: UDITCH_GROUPS[c.group as keyof typeof UDITCH_GROUPS] }));
  return (
    <ZahirPage
      title={`Hutang · ${d.supplier}`}
      sub={`${tgl(d.debt_date)} · ${rp(d.amount)} · ${sisa > 0.5 ? `sisa ${rp(sisa)}` : "lunas"}${d.due_date ? ` · jatuh tempo ${tgl(d.due_date)}` : ""}`}
      hub="/anak-usaha/hutang-piutang?tab=hutang"
      actions={canEdit && !fromMaterial ? <>
        <Link href={`/anak-usaha/hutang-piutang/${d.id}?ubah=1`} className="btn btn-ghost btn-sm">Ubah</Link>
        <ActionButton action={deleteDebt.bind(null, d.id)} label="Hapus" confirmText={`Hapus hutang ${d.supplier} beserta ${pays.length} pembayarannya? Baris kasnya di Operational U-Ditch ikut dihapus.`} className="btn btn-ghost btn-sm" />
      </> : undefined}
    >
      {sp.ok && <p className="alert alert-ok">{sp.ok === "bayar" ? "Pembayaran tercatat dan sudah keluar dari saldo Lina di Operational U-Ditch." : "Hutang tersimpan."}</p>}
      {fromMaterial && <p className="small muted">Hutang ini dibuat otomatis dari pembelian tempo di <Link href="/anak-usaha/bahan-baku">Bahan Baku IBN</Link>; ubah jumlahnya dari sana.</p>}
      {canEdit && sp.ubah && !fromMaterial ? (
        <DebtForm value={{ id: d.id, debtDate: d.debt_date, supplier: d.supplier, description: d.description, amount: d.amount, dueDate: d.due_date ?? "", category: d.category ?? "", note: d.note }} categories={catOpts} />
      ) : (
        <dl className="kv">
          <dt>Pemasok / pihak</dt><dd><b>{d.supplier}</b></dd>
          <dt>Keterangan</dt><dd>{d.description || "-"}</dd>
          <dt>Kategori</dt><dd>{categoryLabel(d.category)}</dd>
          <dt>Jumlah hutang</dt><dd>{rp(d.amount)}</dd>
          <dt>Sudah dibayar</dt><dd>{rp(paid)}</dd>
          <dt>Sisa</dt><dd><b>{sisa > 0.5 ? rp(sisa) : "Lunas"}</b></dd>
          {d.note && <><dt>Catatan</dt><dd className="pre">{d.note}</dd></>}
          <dt>Dicatat oleh</dt><dd>{d.created_by_name || "-"}</dd>
        </dl>
      )}
      <h2 className="form-sub">Pembayaran</h2>
      <div className="admin-table">
        <table>
          <thead><tr><th>Tanggal</th><th>Dibayar dari</th><th>Catatan</th><th>Oleh</th><th className="num">Jumlah</th><th /></tr></thead>
          <tbody>
            {pays.length ? pays.map((p) => (
              <tr key={p.id}>
                <td>{tgl(p.pay_date)}</td>
                <td>{ACCOUNT_BY_KEY[p.account as UditchAccount]?.label ?? p.account}</td>
                <td>{p.note || "-"}</td>
                <td>{p.created_by_name || "-"}</td>
                <td className="num">{rp(p.amount)}</td>
                <td>{canEdit && <ActionButton action={deleteDebtPayment.bind(null, p.id)} label="Hapus" confirmText={`Hapus pembayaran ${rp(p.amount)} tanggal ${tgl(p.pay_date)}?`} className="link-btn" />}</td>
              </tr>
            )) : <tr><td colSpan={6} className="muted">Belum ada pembayaran.</td></tr>}
          </tbody>
        </table>
      </div>
      {canEdit && sisa > 0.5 && <DebtPayForm debtId={d.id} remaining={sisa} today={today()} />}
    </ZahirPage>
  );
}
