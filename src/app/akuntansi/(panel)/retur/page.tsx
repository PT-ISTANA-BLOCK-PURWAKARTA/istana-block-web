// Daftar Retur Penjualan / Retur Pembelian.
import Link from "next/link";
import { ListFilter } from "@/components/erp/ListFilter";
import { PageHead } from "@/components/erp/ui";
import { getDb } from "@/db";
import { requireModule } from "@/lib/auth";
import { listReturns, SETTLEMENT_LABEL } from "@/lib/erp/returnsGiro";
import { hits, norm } from "@/lib/erp/listFilter";
import { formatAmount, isDate, tgl } from "@/lib/erp/util";

export const metadata = { title: "Retur" };
export const dynamic = "force-dynamic";

export default async function Retur({ searchParams }: { searchParams: Promise<{ jenis?: string; q?: string; selesai?: string; from?: string; to?: string; ok?: string }> }) {
  await requireModule("keuangan");
  const sp = await searchParams;
  const kind = sp.jenis === "pembelian" ? "pembelian" : "penjualan";
  const from = isDate(sp.from) ? sp.from : "";
  const to = isDate(sp.to) ? sp.to : "";
  const term = norm(sp.q);
  const db = await getDb();
  const all = await listReturns(db, kind, from || "0000-01-01", to || "9999-12-31");
  const rows = all.filter((r) => (!sp.selesai || r.settlement === sp.selesai) && hits(term, r.number, r.contactName, r.docNumber));
  const path = kind === "pembelian" ? "/akuntansi/retur?jenis=pembelian" : "/akuntansi/retur";
  const active = !!(term || sp.selesai || from || to);
  return (
    <>
      <PageHead title={kind === "penjualan" ? "Retur Penjualan" : "Retur Pembelian"} sub={kind === "penjualan" ? "Barang dikembalikan pelanggan: mengurangi penjualan & PPN keluaran, lalu memotong tagihan, jadi uang muka, atau dikembalikan tunai." : "Barang dikembalikan ke pemasok: mengurangi persediaan/beban & PPN masukan, lalu memotong tagihan, jadi uang muka, atau uang kembali."}>
        <Link href={`/akuntansi/retur/baru?jenis=${kind}`} className="btn btn-primary btn-sm">+ Retur {kind} baru</Link>
      </PageHead>
      {sp.ok && <p className="alert alert-ok">{sp.ok === "dihapus" ? "Retur dihapus." : `Tersimpan: ${sp.ok}`}</p>}
      <nav className="zt-tabs">
        <Link href="/akuntansi/retur" aria-current={kind === "penjualan" ? "page" : undefined}>Retur Penjualan</Link>
        <Link href="/akuntansi/retur?jenis=pembelian" aria-current={kind === "pembelian" ? "page" : undefined}>Retur Pembelian</Link>
      </nav>
      <ListFilter
        q={sp.q} placeholder={`Cari nomor, ${kind === "penjualan" ? "pelanggan" : "pemasok"}, faktur asal`} from={from} to={to} hidden={{ jenis: kind }}
        selects={[{ name: "selesai", label: "Penyelesaian", all: "Semua penyelesaian", value: sp.selesai, options: Object.entries(SETTLEMENT_LABEL).map(([value, label]) => ({ value, label })) }]}
        reset={path} active={active}
      />
      <div className="admin-table">
        <table>
          <thead><tr><th>Tanggal</th><th>Nomor</th><th>{kind === "penjualan" ? "Pelanggan" : "Pemasok"}</th><th>Faktur asal</th><th>Penyelesaian</th><th className="num">Total</th></tr></thead>
          <tbody>
            {rows.map((r) => <tr key={r.id}><td className="nowrap">{tgl(r.date)}</td><td><Link href={`/akuntansi/retur/${r.id}`}>{r.number}</Link></td><td>{r.contactName}</td><td>{r.docNumber ?? "-"}</td><td className="small">{SETTLEMENT_LABEL[r.settlement]}</td><td className="num">{formatAmount(r.total)}</td></tr>)}
            {!rows.length && <tr><td colSpan={6} className="muted">{active ? "Tidak ada retur yang cocok." : "Belum ada retur."}</td></tr>}
          </tbody>
          {rows.length > 0 && <tfoot><tr><th colSpan={5}>Jumlah</th><th className="num">{formatAmount(rows.reduce((s, r) => s + Number(r.total), 0))}</th></tr></tfoot>}
        </table>
      </div>
    </>
  );
}
