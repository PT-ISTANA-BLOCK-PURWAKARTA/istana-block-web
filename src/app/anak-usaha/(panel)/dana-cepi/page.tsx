import { desc, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAnak } from "@/lib/auth";
import { can } from "@/lib/roles";
import { tambahDanaCepi, hapusDanaCepi } from "./actions";
import { DANA_CEPI_KINDS } from "@/lib/ops/danaCepi";
import { ZahirPage } from "@/components/erp/ZahirPage";

export const metadata = { title: "Dana Cepi" };

const rupiah = (n: number | null | undefined) => "Rp " + Math.round(n ?? 0).toLocaleString("id-ID");
const hariIni = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });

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
    <ZahirPage title="Dana Cepi" sub="Dana masuk (setoran kantor, Pinjaman IB, Pinjaman lain) ditambah pendapatan lain yang diterima Cepi, dikurangi biaya mobil bersumber Dana Cepi dan pembayaran hutang dari Dana Cepi." hub="/anak-usaha/menu/ekspedisi">
      <div className="card" style={{ padding: 16, marginBottom: 20, display: "grid", gap: 6 }}>
        <strong style={{ fontSize: 22 }}>{rupiah(saldo)}</strong>
        <p className="muted" style={{ margin: 0 }}>
          Masuk {rupiah(r.setoran)} setoran + {rupiah(r.pinjamanIb)} Pinjaman IB + {rupiah(r.pinjamanLain)} Pinjaman lain + {rupiah(r.pendapatan)} pendapatan lain · keluar {rupiah(r.keluar)} biaya mobil{r.bayarHutang ? ` + ${rupiah(r.bayarHutang)} bayar hutang` : ""}.
        </p>
        {saldo < 0 && <p style={{ margin: 0, color: "#b91c1c" }}>Saldo minus — pengeluaran Dana Cepi lebih besar dari dana masuk yang tercatat.</p>}
      </div>
      {bolehPinjam && (
        <form action={tambahDanaCepi} className="card" style={{ padding: 16, marginBottom: 20, display: "grid", gap: 10 }}>
          <strong>Catat dana masuk</strong>
          <p className="muted small" style={{ margin: 0 }}>Pinjaman IB otomatis tercatat di <a href="/anak-usaha/piutang-cepi">Piutang Cepi</a>; Pinjaman lain otomatis jadi hutang di <a href="/anak-usaha/hutang-piutang-ekspedisi?tab=hutang">Hutang Piutang Ekspedisi</a>.</p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <select name="jenis" defaultValue={boleh ? "setoran" : "pinjaman_lain"} style={{ flex: 1, minWidth: 170 }} aria-label="Jalur dana masuk">
              {Object.entries(DANA_CEPI_KINDS).filter(([k]) => boleh || k === "pinjaman_lain").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <input name="tanggal" type="date" defaultValue={hariIni()} required style={{ flex: 1, minWidth: 150 }} aria-label="Tanggal" />
            <input name="jumlah" inputMode="numeric" placeholder="Jumlah (Rp)" required style={{ flex: 1, minWidth: 150 }} />
            <input name="sumber" placeholder="Dari / sumber (mis. Kantor, Lina, nama pemberi pinjaman)" style={{ flex: 2, minWidth: 200 }} />
            <input name="jatuhTempo" type="date" title="Jatuh tempo (Pinjaman lain, opsional)" aria-label="Jatuh tempo pinjaman lain (opsional)" style={{ flex: 1, minWidth: 150 }} />
            <input name="catatan" placeholder="Catatan" style={{ flex: 2, minWidth: 180 }} />
          </div>
          <div><button type="submit" className="btn">Simpan</button></div>
        </form>
      )}
      <div className="admin-table">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Jalur</th>
              <th>Dari / sumber</th>
              <th style={{ textAlign: "right" }}>Jumlah</th>
              <th>Catatan</th>
              <th>Dicatat oleh</th>
              {boleh && <th />}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.entryDate}</td>
                <td>{DANA_CEPI_KINDS[row.kind as keyof typeof DANA_CEPI_KINDS] ?? row.kind}</td>
                <td>{row.source || "-"}</td>
                <td style={{ textAlign: "right" }}>{rupiah(row.amount)}</td>
                <td>{row.note || "-"}</td>
                <td>{row.createdByName || "-"}</td>
                {boleh && (
                  <td>
                    <form action={hapusDanaCepi}>
                      <input type="hidden" name="id" value={row.id} />
                      <button type="submit" className="link">Hapus</button>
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
