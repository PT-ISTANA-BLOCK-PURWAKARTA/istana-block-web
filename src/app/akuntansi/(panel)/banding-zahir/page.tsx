// Banding Zahir (permintaan pemilik 03/12/2026): unggah PDF laporan Zahir, bandingkan dengan istanablock.com, review selisihnya.
import Link from "next/link";
import { sql } from "drizzle-orm";
import { ActionButton } from "@/components/erp/ActionButton";
import { PageHead } from "@/components/erp/ui";
import { getDb } from "@/db";
import { requireModule } from "@/lib/auth";
import { deleteRun } from "./actions";
import { ZahirPdfUpload } from "./ZahirPdfUpload";

export const metadata = { title: "Banding Zahir" };
export const dynamic = "force-dynamic";

const KIND: Record<string, string> = { piutang: "Piutang", hutang: "Hutang", akun: "Saldo akun" };
const rp = (v: number) => `Rp${Math.round(v).toLocaleString("id-ID")}`;
const tgl = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export default async function BandingZahir() {
  await requireModule("keuangan");
  const db = await getDb();
  const runs = await db.all<{ id: string; kind: string; title: string; as_of: string; file_name: string; zahir_total: number; web_total: number; counts: string; created_by_name: string | null; created_at: number; belum: number; koreksi: number }>(sql`
    select r.*, (select count(*) from zh_compare_items i where i.run_id = r.id and i.review = 'belum') belum,
      (select count(*) from zh_compare_items i where i.run_id = r.id and i.review = 'koreksi') koreksi
    from zh_compare_runs r order by r.created_at desc limit 100`);
  return (
    <>
      <PageHead title="Banding Zahir" sub="Unggah PDF laporan Zahir, lalu aplikasi membandingkannya dengan data istanablock.com per tanggal yang sama. Setiap selisih bisa direview: sudah dicek atau perlu koreksi." />
      <section className="admin-card" style={{ marginBottom: 20 }}>
        <h2 style={{ marginTop: 0 }}>Banding baru</h2>
        <ZahirPdfUpload />
      </section>
      <div className="admin-table">
        <table>
          <thead><tr><th>Dibuat</th><th>Laporan</th><th>Per tanggal</th><th className="num">Total Zahir</th><th className="num">Total web</th><th className="num">Selisih</th><th>Review</th><th /></tr></thead>
          <tbody>
            {runs.map((r) => {
              const c = JSON.parse(r.counts || "{}") as Record<string, number>;
              const diffs = (c.beda ?? 0) + (c.hanya_zahir ?? 0) + (c.hanya_web ?? 0);
              return (
                <tr key={r.id}>
                  <td className="small">{new Date(r.created_at * 1000).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jakarta" })}<div className="muted">{r.created_by_name}</div></td>
                  <td><Link href={`/akuntansi/banding-zahir/${r.id}`}><b>{KIND[r.kind] ?? r.kind}</b></Link><div className="small muted">{r.file_name}</div></td>
                  <td>{tgl(r.as_of)}</td>
                  <td className="num">{rp(r.zahir_total)}</td>
                  <td className="num">{rp(r.web_total)}</td>
                  <td className="num"><b>{rp(r.zahir_total - r.web_total)}</b><div className="small muted">{diffs} baris beda · {c.cocok ?? 0} cocok</div></td>
                  <td className="small">{Number(r.belum) ? <span className="badge badge-warn">{r.belum} belum direview</span> : <span className="badge badge-on">selesai</span>}{Number(r.koreksi) > 0 && <div><span className="badge badge-danger">{r.koreksi} perlu koreksi</span></div>}</td>
                  <td className="nowrap small"><ActionButton action={deleteRun.bind(null, r.id)} label="Hapus" confirmText="Hapus hasil banding ini?" className="link-btn" /></td>
                </tr>
              );
            })}
            {!runs.length && <tr><td colSpan={8}>Belum ada banding. Unggah PDF Zahir di atas.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
