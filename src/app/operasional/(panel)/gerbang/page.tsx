import { desc, sql } from "drizzle-orm";
import { PageHead } from "@/components/erp/ui";
import { getDb, schema } from "@/db";
import { opsAccess } from "@/lib/erp/ops";
import { can } from "@/lib/roles";
import { catatKeluar, catatMasuk, hapusTrip } from "./actions";

export const metadata = { title: "Buku gerbang" };

/** OUT = keluar pabrik, IN = kembali ke pabrik (padanan `vehicleTrips` app lama). */
const KEPERLUAN: Record<string, string> = {
  kirim: "Kirim (PO)",
  belanja: "Belanja",
  antar: "Antar barang",
  survey: "Survey / sampel",
  lain: "Lainnya",
};

const ops = { timeZone: "Asia/Jakarta" } as const;
const jam = (d: Date | null) => (d ? d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", ...ops }) : "-");
const tanggal = (d: Date | null) => (d ? d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", ...ops }) : "-");
/** IN pada hari berbeda ikut menampilkan tanggalnya. */
const jamMasuk = (keluar: Date | null, masuk: Date | null) => {
  if (!masuk) return "belum kembali";
  const beda = !keluar || keluar.toLocaleDateString("id-ID", ops) !== masuk.toLocaleDateString("id-ID", ops);
  return beda ? `${masuk.toLocaleDateString("id-ID", { day: "2-digit", month: "short", ...ops })} ${jam(masuk)}` : jam(masuk);
};
const lama = (keluar: Date | null, masuk: Date | null) => {
  if (!keluar || !masuk) return "-";
  const menit = Math.round((masuk.getTime() - keluar.getTime()) / 60000);
  if (menit < 0) return "-";
  const h = Math.floor(menit / 60);
  return h ? `${h}j ${menit % 60}m` : `${menit}m`;
};
/** Nilai awal input datetime-local: waktu WIB sekarang. */
const sekarang = () => new Date().toLocaleString("sv-SE", ops).replace(" ", "T").slice(0, 16);

export default async function Gerbang() {
  const { user } = await opsAccess();
  const boleh = can(user.roles, "muat") || can(user.roles, "pengiriman") || can(user.roles, "keuangan");
  const db = await getDb();
  const [perMobil, armada, sopir, rows] = await Promise.all([
    db.all<{ plate: string | null; n: number }>(sql`select plate, count(*) n from ops_vehicle_trips group by plate order by n desc limit 8`),
    db.all<{ plate: string }>(sql`select plate from ops_vehicles where active = 1 order by plate`),
    db.all<{ name: string }>(sql`select name from ops_drivers where active = 1 order by name`),
    db.select().from(schema.vehicleTrips).orderBy(desc(schema.vehicleTrips.outAt), desc(schema.vehicleTrips.id)).limit(100),
  ]);
  const belumKembali = rows.filter((r) => r.outAt && !r.inAt).length;
  return (
    <>
      <PageHead
        title="Buku gerbang"
        sub={`${rows.length} rit terakhir${belumKembali ? ` · ${belumKembali} belum tercatat kembali` : ""}. OUT = keluar pabrik, IN = kembali ke pabrik.`}
      />
      {boleh && (
        <form action={catatKeluar} className="form-section" style={{ marginBottom: 16 }}>
          <h2>Catat kendaraan keluar (OUT)</h2>
          <div className="form-grid cols-4">
            <div className="field">
              <label htmlFor="gb-keluar">Jam keluar</label>
              <input id="gb-keluar" name="keluar" type="datetime-local" defaultValue={sekarang()} required />
            </div>
            <div className="field">
              <label htmlFor="gb-plat">No polisi</label>
              <input id="gb-plat" name="plat" placeholder="Mis. T 8123 AB" list="gerbang-plat" required />
            </div>
            <div className="field">
              <label htmlFor="gb-sopir">Sopir</label>
              <input id="gb-sopir" name="sopir" placeholder="Nama sopir" list="gerbang-sopir" />
            </div>
            <div className="field">
              <label htmlFor="gb-perlu">Keperluan</label>
              <select id="gb-perlu" name="keperluan" defaultValue="belanja">
                {Object.entries(KEPERLUAN).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="gb-brg">Barang / muatan</label>
              <input id="gb-brg" name="barang" placeholder="Barang / muatan" />
            </div>
            <div className="field">
              <label htmlFor="gb-tuj">Tujuan</label>
              <input id="gb-tuj" name="tujuan" placeholder="Tujuan" />
            </div>
            <div className="field span-2">
              <label htmlFor="gb-cat">Keterangan</label>
              <input id="gb-cat" name="catatan" placeholder="Keterangan tambahan" />
            </div>
          </div>
          <div><button type="submit" className="btn btn-primary btn-sm">Catat OUT</button></div>
          <datalist id="gerbang-plat">{armada.map((v) => <option key={v.plate} value={v.plate} />)}</datalist>
          <datalist id="gerbang-sopir">{sopir.map((s) => <option key={s.name} value={s.name} />)}</datalist>
        </form>
      )}
      {perMobil.length > 0 && (
        <div className="admin-table" style={{ marginBottom: 16 }}>
          <table>
            <thead><tr><th>Rit per mobil</th><th className="num">Rit</th></tr></thead>
            <tbody>
              {perMobil.map((r) => (
                <tr key={r.plate ?? "-"}><td><b>{r.plate || "-"}</b></td><td className="num tabular">{r.n}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="admin-table">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>No polisi</th>
              <th>Sopir</th>
              <th>Barang / keperluan</th>
              <th>Tujuan</th>
              <th>OUT</th>
              <th>IN</th>
              <th>Lama</th>
              <th>Dicatat</th>
              {boleh && <th />}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="nowrap">{tanggal(r.outAt)}</td>
                <td><b>{r.plate || "-"}</b></td>
                <td>{r.driverName || "-"}</td>
                <td>{r.cargo || KEPERLUAN[r.purpose] || r.purpose}</td>
                <td>{r.destination || "-"}</td>
                <td className="nowrap">{jam(r.outAt)}</td>
                <td className="nowrap">{!r.inAt ? <span className="badge badge-warn">belum kembali</span> : jamMasuk(r.outAt, r.inAt)}</td>
                <td className="nowrap">{lama(r.outAt, r.inAt)}</td>
                <td className="small muted">{[r.outByName && `out ${r.outByName}`, r.inByName && `in ${r.inByName}`].filter(Boolean).join(" · ") || "-"}</td>
                {boleh && (
                  <td className="nowrap">
                    {!r.inAt && (
                      <form action={catatMasuk} style={{ display: "inline" }}>
                        <input type="hidden" name="id" value={r.id} />
                        <button type="submit" className="btn btn-blue btn-sm">Kembali</button>
                      </form>
                    )}
                    {!r.deliveryId && (
                      <form action={hapusTrip} style={{ display: "inline", marginLeft: 8 }}>
                        <input type="hidden" name="id" value={r.id} />
                        <button type="submit" className="link-btn">Hapus</button>
                      </form>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={boleh ? 10 : 9} className="muted">Belum ada catatan keluar-masuk kendaraan.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
