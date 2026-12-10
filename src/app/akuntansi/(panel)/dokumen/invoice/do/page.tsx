// DO toko / material (tempo) — daftar per toko / perusahaan, sisa & log ambil barang. 10/12/2026.
import Link from "next/link";
import { InvoiceSubTabs } from "@/components/erp/InvoiceSubTabs";
import { PageHead } from "@/components/erp/ui";
import { getDb } from "@/db";
import { requireModule } from "@/lib/auth";
import { listDeliveryOrders } from "@/lib/erp/deliveryOrders";

export const metadata = { title: "DO toko / material" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { aktif: "Aktif", selesai: "Selesai", batal: "Batal" };
const num = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });

export default async function DaftarDo({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireModule("keuangan");
  const sp = await searchParams;
  const db = await getDb();
  const status = sp.status ?? "aktif";
  const rows = (await listDeliveryOrders(db, sp.q)).filter((r) => !status || r.status === status);
  return (
    <>
      <PageHead title="DO toko / material" sub="Tempo · satu DO per toko / perusahaan · barang diambil bertahap lewat surat jalan (log ambil barang)">
        <Link href="/akuntansi/dokumen/invoice/do/baru" className="btn btn-blue btn-sm">+ DO baru</Link>
      </PageHead>
      <InvoiceSubTabs active="do" />
      <form className="filter-bar" method="get">
        <input name="q" defaultValue={sp.q} placeholder="Cari nama toko / nomor DO" aria-label="Cari" />
        <select name="status" defaultValue={status} aria-label="Status"><option value="aktif">Aktif</option><option value="selesai">Selesai</option><option value="batal">Batal</option><option value="">Semua</option></select>
        <button className="btn btn-ghost btn-sm">Tampilkan</button>
      </form>
      <div className="admin-table">
        <table>
          <thead><tr><th>No. DO</th><th>Tanggal</th><th>Toko / perusahaan</th><th>Barang (diambil / DO)</th><th className="num">Surat jalan</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/akuntansi/dokumen/invoice/do/${r.id}`}><b>{r.number}</b></Link><div className="small muted">{r.terms ?? "Tempo"}</div></td>
                <td>{r.doDate}</td>
                <td>{r.customerName}</td>
                <td className="small">{r.lines.map((l) => `${l.name}: ${num(l.taken)}${l.quantity > 0 ? ` / ${num(l.quantity)}` : ""} ${l.unit}`).join(" · ") || "-"}</td>
                <td className="num">{r.log.length}</td>
                <td>{STATUS[r.status] ?? r.status}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="muted">Belum ada DO.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
