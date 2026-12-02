import { desc, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAnak } from "@/lib/auth";
import { can } from "@/lib/roles";
import { tambahPiutangCepi, hapusPiutangCepi } from "./actions";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { Kpis } from "@/components/erp/ui";

export const metadata = { title: "Piutang Cepi" };

const rupiah = (n: number | null | undefined) => "Rp " + Math.round(n ?? 0).toLocaleString("id-ID");
const JENIS: Record<string, string> = { pinjam: "Pinjam dana", bayar: "Bayar piutang" };
const hariIni = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });

export default async function PiutangCepi() {
  const user = await requireAnak("ekspedisi", "keuangan");
  const boleh = can(user.roles, "keuangan");
  // Cepi (izin ekspedisi tanpa keuangan) boleh mencatat pinjamannya sendiri.
  const cepi = !boleh && can(user.roles, "ekspedisi");
  const db = await getDb();
  const [ringkas, rows] = await Promise.all([
    db.all<{ pinjam: number; bayar: number }>(sql`
      select coalesce(sum(case when kind = 'pinjam' then amount else 0 end), 0) pinjam,
             coalesce(sum(case when kind = 'bayar' then amount else 0 end), 0) bayar
        from ops_cepi_loans`),
    db.select().from(schema.cepiLoans).orderBy(desc(schema.cepiLoans.entryDate), desc(schema.cepiLoans.id)).limit(200),
  ]);
  const r = ringkas[0] ?? { pinjam: 0, bayar: 0 };
  const sisa = r.pinjam - r.bayar;
  return (
    <ZahirPage title="Piutang Cepi" sub="Dana Istana Block yang dipinjam Cepi di luar dana operasional mobil, beserta cicilan / potongan gajinya." hub="/anak-usaha/menu/ekspedisi">
      <Kpis items={[
        { label: "Sisa piutang Cepi", value: rupiah(sisa), sub: sisa > 0 ? "Belum lunas ke Istana Block" : "Lunas", tone: sisa > 0 ? "warn" : "ok" },
        { label: "Total pinjam", value: rupiah(r.pinjam), sub: "Akumulasi pinjaman" },
        { label: "Total dibayar", value: rupiah(r.bayar), sub: "Cicilan & potongan gaji", tone: "ok" },
      ]} />
      {(boleh || cepi) && (
        <form action={tambahPiutangCepi} className="form-section">
          <h2>{boleh ? "Catat pinjaman / pembayaran piutang" : "Catat pinjaman"}</h2>
          <div className="form-grid cols-4">
            <div className="field">
              <label htmlFor="pc-tgl">Tanggal</label>
              <input id="pc-tgl" name="tanggal" type="date" defaultValue={hariIni()} required />
            </div>
            <div className="field">
              <label htmlFor="pc-jenis">Jenis transaksi</label>
              <select id="pc-jenis" name="jenis" defaultValue="pinjam">
                <option value="pinjam">Pinjam dana</option>
                {boleh && <option value="bayar">Bayar piutang</option>}
              </select>
            </div>
            <div className="field">
              <label htmlFor="pc-jml">Jumlah (Rp)</label>
              <input id="pc-jml" name="jumlah" inputMode="numeric" placeholder="0" required />
            </div>
            <div className="field">
              <label htmlFor="pc-cara">Cara bayar</label>
              <input id="pc-cara" name="cara" placeholder="Mis. potong gaji, transfer" />
            </div>
            <div className="field span-4">
              <label htmlFor="pc-catatan">Catatan</label>
              <input id="pc-catatan" name="catatan" placeholder="Keterangan tambahan" />
            </div>
          </div>
          <div>
            <button type="submit" className="btn btn-primary btn-sm">Simpan catatan</button>
          </div>
        </form>
      )}
      <div className="admin-table">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Jenis</th>
              <th className="num">Jumlah</th>
              <th>Cara bayar</th>
              <th>Catatan</th>
              <th>Dicatat oleh</th>
              {(boleh || cepi) && <th />}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="nowrap">{row.entryDate}</td>
                <td><span className={`badge ${row.kind === "bayar" ? "badge-on" : "badge-warn"}`}>{JENIS[row.kind] ?? row.kind}</span></td>
                <td className="num tabular"><b>{rupiah(row.amount)}</b></td>
                <td>{row.method || "-"}</td>
                <td>{row.note || "-"}</td>
                <td className="small muted">{row.createdByName || "-"}</td>
                {(boleh || cepi) && (
                  <td className="nowrap">
                    {(boleh || (row.kind === "pinjam" && row.createdBy === user.id)) && (
                      <form action={hapusPiutangCepi}>
                        <input type="hidden" name="id" value={row.id} />
                        <button type="submit" className="link-btn">Hapus</button>
                      </form>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={boleh || cepi ? 7 : 6} className="muted">Belum ada pinjaman / pembayaran piutang Cepi.</td></tr>}
          </tbody>
        </table>
      </div>
    </ZahirPage>
  );
}
