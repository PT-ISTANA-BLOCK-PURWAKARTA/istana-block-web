import { PrintLink } from "@/components/docs/PrintLink";
import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAnak } from "@/lib/auth";
import { can } from "@/lib/roles";
import { tambahDanaCepi, hapusDanaCepi } from "./actions";
import { DANA_CEPI_KINDS } from "@/lib/ops/danaCepi";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { Kpis } from "@/components/erp/ui";

export const metadata = { title: "Dana Cepi" };

const rupiah = (n: number | null | undefined) => "Rp " + Math.round(n ?? 0).toLocaleString("id-ID");
const hariIni = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
const KIND_BADGE: Record<string, string> = {
  setoran: "badge-info",
  pinjaman_ib: "badge-warn",
  pinjaman_lain: "badge-danger",
};

export default async function DanaCepi() {
  const user = await requireAnak("ekspedisi", "keuangan");
  const boleh = can(user.roles, "keuangan");
  // Cepi boleh mencatat Pinjaman lain sendiri; setoran & Pinjaman IB tetap oleh Keuangan.
  const bolehPinjam = boleh || can(user.roles, "ekspedisi");
  const db = await getDb();
  const [ringkas, rows] = await Promise.all([
    // Saldo = dana masuk dari kantor + pendapatan lain yang dipegang Cepi − biaya mobil bersumber "Dana Cepi".
    db.all<{ setoran: number; pinjamanIb: number; pinjamanLain: number; pendapatan: number; keluar: number; bayarHutang: number }>(sql`
      select
        (select coalesce(sum(amount), 0) from ops_fleet_cash where kind = 'setoran') setoran,
        (select coalesce(sum(amount), 0) from ops_fleet_cash where kind = 'pinjaman_ib') pinjamanIb,
        (select coalesce(sum(amount), 0) from ops_fleet_cash where kind = 'pinjaman_lain') pinjamanLain,
        (select coalesce(sum(p.amount), 0) from ops_uditch_debt_payments p join ops_uditch_debts d on d.id = p.debt_id where d.unit = 'ekspedisi' and p.account = 'dana_cepi') bayarHutang,
        (select coalesce(sum(total), 0) from ops_fleet_expenses
          where fund = 'cepi' and kind = 'pendapatan'
            and (approval_status is null or approval_status in ('ok', 'disetujui'))
            and coalesce(payment, '') not like 'belum%') pendapatan,
        (select coalesce(sum(total), 0) from ops_fleet_expenses
          where fund = 'cepi' and kind not in ('sewa', 'pendapatan')
            and (approval_status is null or approval_status in ('ok', 'disetujui'))) keluar`),
    db.select().from(schema.fleetCash).orderBy(desc(schema.fleetCash.entryDate), desc(schema.fleetCash.id)).limit(200),
  ]);
  const r = ringkas[0] ?? { setoran: 0, pinjamanIb: 0, pinjamanLain: 0, pendapatan: 0, keluar: 0, bayarHutang: 0 };
  const masuk = r.setoran + r.pinjamanIb + r.pinjamanLain + r.pendapatan;
  const saldo = masuk - r.keluar - r.bayarHutang;
  return (
    <ZahirPage title="Dana Cepi" sub="Dana masuk (setoran kantor, Pinjaman IB, Pinjaman lain) ditambah pendapatan lain yang diterima Cepi, dikurangi biaya mobil bersumber Dana Cepi dan pembayaran hutang dari Dana Cepi." hub="/anak-usaha/menu/ekspedisi" actions={<PrintLink href="/anak-usaha/cetak/cashflow-ekspedisi" title={"Cashflow ekspedisi"} className="btn btn-ghost btn-sm">Laporan A4</PrintLink>}>
      <Kpis items={[
        { label: "Saldo Dana Cepi", value: rupiah(saldo), sub: saldo < 0 ? "Pengeluaran melebihi dana masuk" : "Tersedia untuk operasional armada", tone: saldo < 0 ? "bad" : "ok" },
        { label: "Total dana masuk", value: rupiah(masuk), sub: `setoran ${rupiah(r.setoran)} · Pinjaman IB ${rupiah(r.pinjamanIb)} · lain ${rupiah(r.pinjamanLain + r.pendapatan)}` },
        { label: "Keluar & bayar hutang", value: rupiah(r.keluar + r.bayarHutang), sub: `biaya mobil ${rupiah(r.keluar)}${r.bayarHutang ? ` · bayar hutang ${rupiah(r.bayarHutang)}` : ""}` },
      ]} />
      {saldo < 0 && (
        <p className="alert alert-error" role="alert">
          Saldo minus — pengeluaran Dana Cepi lebih besar dari dana masuk yang tercatat.
        </p>
      )}
      {bolehPinjam && (
        <form action={tambahDanaCepi} className="form-section">
          <div>
            <h2>Catat dana masuk</h2>
            <p className="muted small" style={{ marginTop: 4 }}>
              Pinjaman IB otomatis tercatat di <Link href="/anak-usaha/piutang-cepi">Piutang Cepi</Link>; Pinjaman lain otomatis jadi hutang di <Link href="/anak-usaha/hutang-piutang-ekspedisi?tab=hutang">Hutang Piutang Ekspedisi</Link>.
            </p>
          </div>
          <div className="form-grid cols-4">
            <div className="field">
              <label htmlFor="dc-jenis">Jalur dana masuk</label>
              <select id="dc-jenis" name="jenis" defaultValue={boleh ? "setoran" : "pinjaman_lain"}>
                {Object.entries(DANA_CEPI_KINDS).filter(([k]) => boleh || k === "pinjaman_lain").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="dc-tgl">Tanggal</label>
              <input id="dc-tgl" name="tanggal" type="date" defaultValue={hariIni()} required />
            </div>
            <div className="field">
              <label htmlFor="dc-jml">Jumlah (Rp)</label>
              <input id="dc-jml" name="jumlah" inputMode="numeric" placeholder="0" required />
            </div>
            <div className="field">
              <label htmlFor="dc-tempo">Jatuh tempo (opsional)</label>
              <input id="dc-tempo" name="jatuhTempo" type="date" title="Jatuh tempo (Pinjaman lain, opsional)" />
            </div>
            <div className="field span-2">
              <label htmlFor="dc-sumber">Dari / sumber</label>
              <input id="dc-sumber" name="sumber" placeholder="Mis. Kantor, Lina, nama pemberi pinjaman" />
            </div>
            <div className="field span-2">
              <label htmlFor="dc-catatan">Catatan</label>
              <input id="dc-catatan" name="catatan" placeholder="Keterangan tambahan" />
            </div>
          </div>
          <div>
            <button type="submit" className="btn btn-primary btn-sm">Simpan dana masuk</button>
          </div>
        </form>
      )}
      <div className="admin-table">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Jalur</th>
              <th>Dari / sumber</th>
              <th className="num">Jumlah</th>
              <th>Catatan</th>
              <th>Dicatat oleh</th>
              {boleh && <th />}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="nowrap">{row.entryDate}</td>
                <td><span className={`badge ${KIND_BADGE[row.kind] ?? "badge-off"}`}>{DANA_CEPI_KINDS[row.kind as keyof typeof DANA_CEPI_KINDS] ?? row.kind}</span></td>
                <td>{row.source || "-"}</td>
                <td className="num tabular"><b>{rupiah(row.amount)}</b></td>
                <td>{row.note || "-"}</td>
                <td className="small muted">{row.createdByName || "-"}</td>
                {boleh && (
                  <td className="nowrap">
                    <form action={hapusDanaCepi}>
                      <input type="hidden" name="id" value={row.id} />
                      <button type="submit" className="link-btn">Hapus</button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={boleh ? 7 : 6} className="muted">Belum ada dana masuk ke Cepi.</td></tr>}
          </tbody>
        </table>
      </div>
    </ZahirPage>
  );
}
