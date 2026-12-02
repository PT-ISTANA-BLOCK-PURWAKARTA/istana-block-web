// Kasbon: karyawan pabrik (Keuangan) atau sopir (Ekspedisi Istana Block, dicatat PIC Kendaraan). Rekap sisa per nama + riwayat.
import { and, desc, eq, sql } from "drizzle-orm";
import { hapusKasbon, tambahKasbon } from "@/app/akuntansi/(panel)/kasbon/actions";
import { Kpis, PageHead } from "@/components/erp/ui";
import { getDb, schema } from "@/db";

const rupiah = (n: number | null | undefined) => "Rp " + Math.round(n ?? 0).toLocaleString("id-ID");
const JENIS: Record<string, string> = { kasbon: "Kasbon", bayar: "Bayar" };
const KATEGORI: Record<string, string> = { utama: "Utama", bulanan: "Bulanan", mingguan: "Mingguan" };
const hariIni = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });

export async function KasbonBoard({ driver, canEdit }: { driver: boolean; canEdit: boolean }) {
  const db = await getDb();
  const t = schema.kasbonEntries;
  const who = driver ? "sopir" : "karyawan";
  const [rekap, rows] = await Promise.all([
    db.all<{ employee_name: string; kasbon: number | null; bayar: number | null }>(
      sql`select employee_name,
                 sum(case when kind = 'kasbon' then amount else 0 end) kasbon,
                 sum(case when kind = 'bayar' then amount else 0 end) bayar
            from ops_kasbon_entries
           where is_driver = ${driver ? 1 : 0}
           group by employee_name
           order by employee_name`,
    ),
    db.select().from(t).where(and(eq(t.isDriver, driver))).orderBy(desc(t.entryDate), desc(t.createdAt)).limit(300),
  ]);
  const totalKasbon = rekap.reduce((n, r) => n + (r.kasbon ?? 0), 0);
  const totalBayar = rekap.reduce((n, r) => n + (r.bayar ?? 0), 0);
  const sisaKasbon = totalKasbon - totalBayar;
  return (
    <>
      <PageHead
        title={driver ? "Kasbon sopir" : "Kasbon karyawan"}
        sub={driver ? "Kasbon sopir Ekspedisi Istana Block (dicatat PIC Kendaraan). Kasbon karyawan pabrik ada di Keuangan." : "Kasbon karyawan pabrik (kecuali sopir). Kasbon sopir ada di Anak Perusahaan → Ekspedisi."}
      />
      <Kpis items={[
        { label: `Sisa kasbon ${who}`, value: rupiah(sisaKasbon), sub: `${rekap.length} ${who} tercatat`, tone: sisaKasbon > 0 ? "warn" : "ok" },
        { label: "Total kasbon", value: rupiah(totalKasbon), sub: `${rows.length} catatan` },
        { label: "Total dibayar", value: rupiah(totalBayar), sub: "Pelunasan & cicilan", tone: "ok" },
      ]} />
      {canEdit && (
        <form action={tambahKasbon} className="form-section" style={{ marginBottom: 16 }}>
          <input type="hidden" name="sopir" value={driver ? "1" : "0"} />
          <h2>Catat kasbon / pembayaran {who}</h2>
          <div className="form-grid cols-4">
            <div className="field span-2">
              <label htmlFor="kb-nama">{driver ? "Nama sopir" : "Nama karyawan"}</label>
              <input id="kb-nama" name="karyawan" placeholder={driver ? "Nama sopir" : "Nama karyawan"} required />
            </div>
            <div className="field">
              <label htmlFor="kb-tgl">Tanggal</label>
              <input id="kb-tgl" name="tanggal" type="date" defaultValue={hariIni()} required />
            </div>
            <div className="field">
              <label htmlFor="kb-jml">Jumlah (Rp)</label>
              <input id="kb-jml" name="jumlah" inputMode="numeric" placeholder="0" required />
            </div>
            <div className="field">
              <label htmlFor="kb-jenis">Jenis</label>
              <select id="kb-jenis" name="jenis" defaultValue="kasbon">
                <option value="kasbon">Kasbon</option>
                <option value="bayar">Bayar</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="kb-kat">Kategori</label>
              <select id="kb-kat" name="kategori" defaultValue="utama">
                <option value="utama">Utama</option>
                <option value="bulanan">Bulanan</option>
                <option value="mingguan">Mingguan</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="kb-cara">Cara bayar</label>
              <select id="kb-cara" name="cara" defaultValue="cash">
                <option value="cash">Cash</option>
                <option value="transfer">Transfer</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="kb-cat">Catatan</label>
              <input id="kb-cat" name="catatan" placeholder="Keterangan tambahan" />
            </div>
          </div>
          <div>
            <button type="submit" className="btn btn-primary btn-sm">Simpan kasbon</button>
          </div>
        </form>
      )}
      <div className="admin-table" style={{ marginBottom: 16 }}>
        <table>
          <thead>
            <tr><th>{driver ? "Sopir" : "Karyawan"}</th><th className="num">Kasbon</th><th className="num">Dibayar</th><th className="num">Sisa</th></tr>
          </thead>
          <tbody>
            {rekap.map((r) => (
              <tr key={r.employee_name}>
                <td><b>{r.employee_name}</b></td>
                <td className="num tabular">{rupiah(r.kasbon)}</td>
                <td className="num tabular">{rupiah(r.bayar)}</td>
                <td className="num tabular"><b>{rupiah((r.kasbon ?? 0) - (r.bayar ?? 0))}</b></td>
              </tr>
            ))}
            {!rekap.length && <tr><td colSpan={4} className="muted">Belum ada kasbon {who}.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="admin-table">
        <table>
          <thead>
            <tr><th>Tanggal</th><th>{driver ? "Sopir" : "Karyawan"}</th><th>Jenis</th><th>Kategori</th><th>Cara</th><th className="num">Jumlah</th><th>Catatan</th><th>Dicatat oleh</th>{canEdit && <th />}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="nowrap">{r.entryDate}</td>
                <td><b>{r.employeeName}</b></td>
                <td><span className={`badge ${r.kind === "bayar" ? "badge-on" : "badge-warn"}`}>{JENIS[r.kind] ?? r.kind}</span></td>
                <td>{r.category ? KATEGORI[r.category] ?? r.category : "-"}</td>
                <td>{r.payMethod === "transfer" ? "Transfer" : r.payMethod === "cash" ? "Cash" : "-"}{r.fundedBy === "ib" ? " · dana PT" : ""}</td>
                <td className="num tabular"><b>{rupiah(r.amount)}</b></td>
                <td>{r.note || "-"}</td>
                <td className="small muted">{r.createdByName || "-"}</td>
                {canEdit && (
                  <td className="nowrap">
                    <form action={hapusKasbon}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="sopir" value={driver ? "1" : "0"} />
                      <button type="submit" className="link-btn">Hapus</button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={canEdit ? 9 : 8} className="muted">Belum ada catatan kasbon.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
