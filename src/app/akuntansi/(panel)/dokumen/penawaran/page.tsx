// Surat Penawaran (Keuangan): daftar + cari + status. Pembuatan surat hanya di Keuangan; Operasional melihat saja.
import Link from "next/link";
import { and, desc, gte, like, lt, or, sql } from "drizzle-orm";
import { ListFilter } from "@/components/erp/ListFilter";
import { PageHead } from "@/components/erp/ui";
import { getDb, schema } from "@/db";
import { requireSales } from "@/lib/auth";
import { dateBounds, dateRange } from "@/lib/erp/dateFilter";
import { QUOTATION_STATUS_LABEL } from "@/lib/erp/quotation";

export const metadata = { title: "Surat Penawaran" };
export const dynamic = "force-dynamic";

const tanggal = (d: Date) => d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
type Item = { price: number; quantity?: number | null };

export default async function DaftarPenawaran({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; dari?: string; sampai?: string }> }) {
  await requireSales();
  const sp = await searchParams;
  const db = await getDb();
  const term = sp.q?.trim();
  const { dari, sampai } = dateRange(sp);
  const { from, to } = dateBounds({ dari, sampai });
  const all = await db.select().from(schema.quotations)
    .where(and(from ? gte(schema.quotations.quoteDate, from) : undefined, to ? lt(schema.quotations.quoteDate, to) : undefined, term ? or(like(schema.quotations.number, `%${term}%`), like(schema.quotations.customerName, `%${term}%`), like(schema.quotations.projectName, `%${term}%`), like(schema.quotations.location, `%${term}%`)) : undefined))
    .orderBy(desc(schema.quotations.seq), desc(schema.quotations.quoteDate)).limit(500);
  const rows = sp.status ? all.filter((r) => r.status === sp.status) : all;
  // Invoice yang sudah dibuat dari tiap surat (tombol "Buat invoice" sama dengan app kirim).
  const made = new Map<string, { id: string; number: string }[]>();
  for (const i of await db.all<{ id: string; number: string; q: string }>(sql`select id, number, quotation_id q from ops_sales_invoices where quotation_id is not null and issuer not in ('ud', 'eib', 'ibn') order by seq`)) made.set(i.q, [...(made.get(i.q) ?? []), i]);
  const count = (s: string) => all.filter((r) => r.status === s).length;
  return (
    <>
      <PageHead title="Surat Penawaran" sub="Nomor otomatis melanjutkan 01.xxx/IBP · harga diisi manual · cetak dengan TTD otomatis">
        <Link href="/akuntansi/dokumen/penawaran/baru" className="btn btn-blue btn-sm">+ Surat penawaran baru</Link>
      </PageHead>
      <ListFilter
        q={sp.q} placeholder="Cari nomor, pelanggan, proyek, lokasi" from={dari} to={sampai} names={["dari", "sampai"]}
        selects={[{ name: "status", label: "Status", all: `Semua status (${all.length})`, value: sp.status, options: Object.entries(QUOTATION_STATUS_LABEL).map(([k, l]) => ({ value: k, label: `${l} (${count(k)})` })) }]}
        reset="/akuntansi/dokumen/penawaran" active={!!(term || sp.status || dari || sampai)}
      />
      <div className="admin-table">
        <table>
          <thead><tr><th>Nomor</th><th>Tanggal</th><th>Kepada</th><th>Proyek / pekerjaan</th><th className="num">Barang</th><th className="num">Total (bila ada volume)</th><th>Status</th><th>Penanda tangan</th><th>Invoice</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const items = (r.items ?? []) as unknown as Item[];
              const total = items.reduce((s, i) => s + (i.quantity ?? 0) * i.price, 0);
              return (
                <tr key={r.id}>
                  <td><Link href={`/akuntansi/dokumen/penawaran/${r.id}`}><b>{r.number}</b></Link></td>
                  <td>{tanggal(r.quoteDate)}</td>
                  <td>{r.customerName}{r.attnName && <div className="small muted">U.p. {r.attnName}</div>}</td>
                  <td>{r.projectName || "-"}{r.work && <div className="small muted">{r.work}</div>}</td>
                  <td className="num">{items.length}</td>
                  <td className="num">{total ? `Rp ${Math.round(total).toLocaleString("id-ID")}` : "-"}</td>
                  <td><span className={`badge badge-${r.status}`}>{QUOTATION_STATUS_LABEL[r.status] ?? r.status}</span></td>
                  <td>{r.signerName || "-"}</td>
                  <td className="small">
                    {(made.get(r.id) ?? []).map((i) => <div key={i.id}><Link href={`/akuntansi/dokumen/invoice/${i.id}`}>{i.number}</Link></div>)}
                    <Link href={`/akuntansi/dokumen/invoice/baru?penawaran=${r.id}`} className="btn btn-ghost btn-sm">Buat invoice</Link>
                  </td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={9} className="muted">{term || sp.status || dari || sampai ? "Tidak ada surat penawaran yang cocok." : "Belum ada surat penawaran."}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
