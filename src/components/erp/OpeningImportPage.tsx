// Halaman impor saldo awal per faktur (dipakai Penjualan → piutang dan Pembelian → hutang) + daftar batch dengan tombol batalkan.
import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { ActionButton } from "@/components/erp/ActionButton";
import { ListFilter } from "@/components/erp/ListFilter";
import { OpeningImport } from "@/components/erp/OpeningImport";
import { BackLink, PageHead } from "@/components/erp/ui";
import { cancelOpeningBatch } from "@/app/akuntansi/actions/openingImport";
import { getDb, schema } from "@/db";
import { requireModule } from "@/lib/auth";
import type { OpeningKind } from "@/lib/erp/openingImport";
import { formatAmount, isDate, tgl, today } from "@/lib/erp/util";

const rp = (n: number) => (n < 0 ? `(${Math.abs(n).toLocaleString("id-ID")})` : n.toLocaleString("id-ID"));

export async function OpeningImportPage({ kind, searchParams }: { kind: OpeningKind; searchParams: Promise<{ q?: string; status?: string; from?: string; to?: string }> }) {
  await requireModule("keuangan");
  const db = await getDb();
  const batches = await db.select().from(schema.openingBatches).where(eq(schema.openingBatches.kind, kind)).orderBy(desc(schema.openingBatches.createdAt));
  // Faktur hasil impor bisa dicari (nomor web/Zahir, nama), per tanggal faktur dan status bayar.
  const sp = await searchParams;
  const term = sp.q?.trim();
  const from = isDate(sp.from) ? sp.from : "";
  const to = isDate(sp.to) ? sp.to : "";
  const table = kind === "piutang" ? sql`fin_invoices` : sql`fin_bills`;
  const like = `%${term ?? ""}%`;
  const imported = batches.length ? (await db.all<{ id: string; number: string; extRef: string | null; date: string; dueDate: string; total: number; paid: number; name: string }>(sql`
    select d.id, d.number, d.ext_ref extRef, d.date, d.due_date dueDate, d.total, d.paid, c.name from ${table} d join fin_contacts c on c.id = d.contact_id
     where d.opening_batch_id is not null and d.void = 0 and (${from} = '' or d.date >= ${from}) and (${to} = '' or d.date <= ${to})
       and (d.number like ${like} or coalesce(d.ext_ref, '') like ${like} or c.name like ${like})
     order by c.name, d.date limit 1000`)).map((d) => ({ ...d, total: Number(d.total), paid: Number(d.paid) })) : [];
  const docs = imported.filter((d) => !sp.status || (sp.status === "lunas" ? d.paid >= d.total : d.paid < d.total));
  const active = !!(term || sp.status || from || to);
  const base = kind === "piutang" ? "/akuntansi/penjualan" : "/akuntansi/pembelian";
  const label = kind === "piutang" ? "Piutang" : "Hutang";
  return (
    <>
      <BackLink href={kind === "piutang" ? "/akuntansi/menu/penjualan" : "/akuntansi/menu/pembelian"}>{kind === "piutang" ? "Penjualan" : "Pembelian"}</BackLink>
      <PageHead title={`Impor Saldo Awal ${label} per Faktur`} sub={`Mengganti saldo total ${label.toLowerCase()} dari Zahir dengan rincian faktur terbuka per ${kind === "piutang" ? "pelanggan" : "pemasok"}, supaya umur ${label.toLowerCase()}, kartu, dan penagihan berjalan.`}>
        <Link href={kind === "piutang" ? "/akuntansi/laporan/piutang" : "/akuntansi/laporan/hutang"} className="btn btn-ghost btn-sm">Laporan umur {label.toLowerCase()}</Link>
      </PageHead>
      <OpeningImport kind={kind} defaultAsOf={today()} />
      <section className="zd-card" style={{ marginTop: 16 }}>
        <h2>Riwayat impor</h2>
        {batches.length ? (
          <div className="admin-table">
            <table className="compact">
              <thead><tr><th>Diimpor</th><th>Posisi</th><th>File</th><th className="num">Faktur</th><th className="num">Total</th><th className="num">Saldo akun</th><th className="num">Selisih</th><th>Alasan</th><th>Oleh</th><th /></tr></thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id} className={b.cancelledAt ? "muted" : ""}>
                    <td>{b.createdAt.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" })}</td>
                    <td>{b.asOf}</td><td className="small">{b.fileName || "-"}</td>
                    <td className="num">{b.rowCount}</td><td className="num">{rp(b.total)}</td><td className="num">{rp(b.glBalance)}</td><td className="num">{b.difference ? rp(b.difference) : "0"}</td>
                    <td className="small">{b.reason || "-"}</td><td className="small">{b.createdByName}</td>
                    <td>{b.cancelledAt ? <span className="small">Dibatalkan{b.cancelledByName ? ` oleh ${b.cancelledByName}` : ""}</span> : <ActionButton action={cancelOpeningBatch.bind(null, b.id)} label="Batalkan impor" confirmText={`Batalkan impor ini? ${b.rowCount} faktur saldo awal akan dihapus.`} className="link-btn" />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="small muted">Belum ada impor.</p>}
      </section>
      {batches.length > 0 && (
        <section style={{ marginTop: 16 }} id="faktur">
          <h2 className="form-sub">Faktur saldo awal</h2>
          <ListFilter
            q={sp.q} placeholder={`Cari nomor, ${kind === "piutang" ? "pelanggan" : "pemasok"}`} from={from} to={to}
            selects={[{ name: "status", label: "Status", all: "Semua status", value: sp.status, options: [{ value: "terbuka", label: "Belum lunas" }, { value: "lunas", label: "Lunas" }] }]}
            reset={`${base}/impor-saldo-${kind}`} active={active}
          />
          <div className="admin-table"><table className="compact">
            <thead><tr><th>Tanggal</th><th>Nomor</th><th>{kind === "piutang" ? "Pelanggan" : "Pemasok"}</th><th>Jatuh tempo</th><th className="num">Total</th><th className="num">Sisa</th></tr></thead>
            <tbody>
              {docs.map((d) => <tr key={d.id}><td className="nowrap">{tgl(d.date)}</td><td><Link href={`${base}/${d.id}`}><b>{d.number}</b></Link>{d.extRef && d.extRef !== d.number && <div className="small muted">{d.extRef}</div>}</td><td>{d.name}</td><td className="nowrap">{tgl(d.dueDate)}</td><td className="num">{formatAmount(d.total)}</td><td className="num">{formatAmount(d.total - d.paid)}</td></tr>)}
              {!docs.length && <tr><td colSpan={6} className="muted">{active ? "Tidak ada faktur yang cocok." : "Belum ada faktur saldo awal."}</td></tr>}
            </tbody>
            {docs.length > 0 && <tfoot><tr><th colSpan={4}>{docs.length} faktur</th><th className="num">{formatAmount(docs.reduce((a, d) => a + d.total, 0))}</th><th className="num">{formatAmount(docs.reduce((a, d) => a + d.total - d.paid, 0))}</th></tr></tfoot>}
          </table></div>
        </section>
      )}
    </>
  );
}
