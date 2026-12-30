import Link from "next/link";
import { and, asc, desc, eq, gte, like, lte, or } from "drizzle-orm";
import { ListFilter } from "@/components/erp/ListFilter";
import { Ok, PageHead, Rp } from "@/components/erp/ui";
import { getDb, schema } from "@/db";
import { requireModule } from "@/lib/auth";
import { isDate, tgl } from "@/lib/erp/util";

export const metadata = { title: "Pembayaran" };

const MAX = 1000;

export default async function Daftar({ searchParams }: { searchParams: Promise<{ ok?: string; q?: string; akun?: string; from?: string; to?: string }> }) {
  await requireModule("keuangan");
  const sp = await searchParams;
  // Seperti Invoice: tanpa tanggal = semua, terbaru di atas.
  const from = isDate(sp.from) ? sp.from : "";
  const to = isDate(sp.to) ? sp.to : "";
  const term = sp.q?.trim();
  const db = await getDb();
  const accounts = await db.selectDistinct({ value: schema.accounts.id, label: schema.accounts.name }).from(schema.payments).innerJoin(schema.accounts, eq(schema.accounts.id, schema.payments.accountId)).orderBy(asc(schema.accounts.name));
  const rows = await db
    .select({ r: schema.payments, c: schema.contacts, a: schema.accounts })
    .from(schema.payments)
    .innerJoin(schema.contacts, eq(schema.contacts.id, schema.payments.contactId))
    .innerJoin(schema.accounts, eq(schema.accounts.id, schema.payments.accountId))
    .where(and(
      from ? gte(schema.payments.date, from) : undefined, to ? lte(schema.payments.date, to) : undefined,
      sp.akun ? eq(schema.payments.accountId, sp.akun) : undefined,
      term ? or(like(schema.payments.number, `%${term}%`), like(schema.contacts.name, `%${term}%`), like(schema.payments.memo, `%${term}%`)) : undefined,
    ))
    .orderBy(desc(schema.payments.date), desc(schema.payments.number))
    .limit(MAX);
  const total = rows.reduce((a, r) => a + r.r.amount, 0);
  return (
    <>
      <PageHead title="Pembayaran" sub="Uang keluar ke pemasok untuk faktur pembelian atau sebagai uang muka.">
        <Link href="/akuntansi/pembayaran/baru" className="btn btn-primary btn-sm">+ Pembayaran</Link>
      </PageHead>
      <Ok ok={sp.ok} />
      <ListFilter
        q={sp.q} placeholder="Cari nomor, pemasok, keterangan" from={from} to={to}
        selects={[{ name: "akun", label: "Akun kas/bank", all: "Semua akun", value: sp.akun, options: accounts }]}
        reset="/akuntansi/pembayaran" active={!!(term || sp.akun || from || to)}
      />
      <div className="admin-table">
        <table>
          <thead><tr><th>Tanggal</th><th>Nomor</th><th>Pemasok</th><th>Akun</th><th>Keterangan</th><th className="num">Jumlah</th></tr></thead>
          <tbody>
            {rows.map(({ r, c, a }) => (
              <tr key={r.id}>
                <td>{tgl(r.date)}</td>
                <td><Link href={`/akuntansi/pembayaran/${r.id}`}><b>{r.number}</b></Link></td>
                <td>{c.name}</td>
                <td className="small">{a.name}</td>
                <td className="small">{r.memo}</td>
                <td className="num"><Rp n={r.amount} /></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="muted">{term || sp.akun || from || to ? "Tidak ada data yang cocok." : "Belum ada data."}</td></tr>}
          </tbody>
          {rows.length > 0 && <tfoot><tr><th colSpan={5}>{rows.length === MAX ? `${MAX.toLocaleString("id-ID")} transaksi terbaru (persempit tanggal untuk yang lebih lama)` : `${rows.length} transaksi`}</th><th className="num"><Rp n={total} /></th></tr></tfoot>}
        </table>
      </div>
    </>
  );
}
