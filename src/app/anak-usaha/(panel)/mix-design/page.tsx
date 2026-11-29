// Mix Design U-Ditch (Anak Perusahaan · U-Ditch, hanya baca): diisi QC Beton di Operasional seperti biasa; setiap mix desain
// dan catatan harian penerapannya untuk produk U-Ditch otomatis tampil di sini untuk Lina. Keputusan pemilik 29/11/2026.
import { sql } from "drizzle-orm";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { getDb } from "@/db";
import type { MaterialLine } from "@/db/erp";
import { requireAnak } from "@/lib/auth";
import { tgl } from "@/lib/erp/util";

export const metadata = { title: "Mix Design U-Ditch" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { diajukan: "Diajukan", disetujui: "Disetujui", ditolak: "Ditolak", gagal: "Gagal" };
const LAYER: Record<string, string> = { badan: "Badan", kepalaan: "Kepalaan", lainnya: "Lainnya" };
const mats = (raw: unknown) => {
  const list = (typeof raw === "string" ? JSON.parse(raw) : raw) as MaterialLine[] | null;
  return (list ?? []).map((m) => `${m.name}${m.qty != null ? ` ${m.qty.toLocaleString("id-ID")} ${m.unit}` : ""}`).join(" · ") || "-";
};
const UDITCH = sql`(lower(product) like '%u-ditch%' or lower(product) like '%uditch%' or lower(product) like '%u ditch%')`;

export default async function MixDesignUditch() {
  await requireAnak("uditch", "keuangan");
  const db = await getDb();
  const [designs, logs] = await Promise.all([
    db.all<{ id: string; name: string; layer: string; product: string; materials: string; notes: string; status: string; active: number; retired_reason: string | null; created_at: number }>(
      sql`select id, name, layer, product, materials, notes, status, active, retired_reason, created_at from qc_mix_designs where ${UDITCH} order by active desc, created_at desc`,
    ),
    db.all<{ id: string; work_date: string; layer: string; product: string; actual_materials: string; mixing_count: number | null; rejects: number | null; status: string; notes: string }>(
      sql`select id, work_date, layer, product, actual_materials, mixing_count, rejects, status, notes from qc_mix_logs where ${UDITCH} order by work_date desc limit 60`,
    ),
  ]);
  return (
    <ZahirPage
      title="Mix Design U-Ditch"
      sub="Diisi QC Beton di Operasional (QC Beton → Mix desain). Semua mix desain & catatan harian produk U-Ditch tampil otomatis di sini. Hanya baca."
      hub="/anak-usaha/menu/uditch"
    >
      <h2 className="form-sub">Mix desain</h2>
      <div className="admin-table">
        <table>
          <thead><tr><th>Nama</th><th>Produk</th><th>Lapisan</th><th>Komposisi</th><th>Status</th><th>Dibuat</th></tr></thead>
          <tbody>
            {designs.length ? designs.map((d) => (
              <tr key={d.id} className={d.active ? "" : "muted"}>
                <td><b>{d.name}</b>{d.notes && <div className="small muted">{d.notes}</div>}</td>
                <td>{d.product}</td>
                <td>{LAYER[d.layer] ?? d.layer}</td>
                <td className="small">{mats(d.materials)}</td>
                <td>{STATUS[d.status] ?? d.status}{!d.active && <div className="small">tidak dipakai{d.retired_reason ? `: ${d.retired_reason}` : ""}</div>}</td>
                <td>{tgl(new Date(d.created_at * 1000).toISOString().slice(0, 10))}</td>
              </tr>
            )) : <tr><td colSpan={6} className="muted">Belum ada mix desain produk U-Ditch. Begitu QC Beton menginput mix desain U-Ditch di Operasional, datanya muncul di sini.</td></tr>}
          </tbody>
        </table>
      </div>
      <h2 className="form-sub">Catatan harian penerapan (60 terakhir)</h2>
      <div className="admin-table">
        <table>
          <thead><tr><th>Tanggal</th><th>Produk</th><th>Lapisan</th><th>Bahan aktual</th><th className="num">Adukan</th><th className="num">Reject</th><th>Status</th></tr></thead>
          <tbody>
            {logs.length ? logs.map((l) => (
              <tr key={l.id}>
                <td>{tgl(l.work_date)}</td>
                <td>{l.product}</td>
                <td>{LAYER[l.layer] ?? l.layer}</td>
                <td className="small">{mats(l.actual_materials)}{l.notes && <div className="muted">{l.notes}</div>}</td>
                <td className="num">{l.mixing_count ?? "-"}</td>
                <td className="num">{l.rejects ?? "-"}</td>
                <td>{l.status}</td>
              </tr>
            )) : <tr><td colSpan={7} className="muted">Belum ada catatan harian U-Ditch.</td></tr>}
          </tbody>
        </table>
      </div>
    </ZahirPage>
  );
}
