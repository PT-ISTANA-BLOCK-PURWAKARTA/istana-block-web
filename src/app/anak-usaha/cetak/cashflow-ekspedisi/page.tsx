// Cetak A4 (mendatar) cashflow ekspedisi: ringkasan periode, posisi Dana Cepi, rekap per mobil, rincian transaksi biaya armada.
import { sql } from "drizzle-orm";
import { PrintDoc, Sign } from "@/components/erp/PrintDoc";
import { getDb } from "@/db";
import { requireAnak } from "@/lib/auth";
import { isDate, today } from "@/lib/erp/util";
import { listFleetExpenses, listFleetVehicles, type FleetExpenseRow } from "@/lib/ops/fleet";
import { EXPENSE_KINDS, FLEET_FUNDS, FLEET_KIND_BY_KEY, FLEET_START_DATE, isIncome } from "@/lib/ops/shared/fleet";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Cetak cashflow ekspedisi", robots: { index: false } };

const idr = (n: number) => Math.round(n).toLocaleString("id-ID");
const tgl = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "2-digit" });
const tglPanjang = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
/** Draf menunggu ACC, ditolak, dan riwayat tidak dihitung (sama seperti rekap Biaya Armada). */
const counted = (e: FleetExpenseRow) => !e.approvalStatus || e.approvalStatus === "ok" || e.approvalStatus === "disetujui";
const statusText = (e: FleetExpenseRow) => (e.approvalStatus === "menunggu" ? "Menunggu ACC" : e.approvalStatus === "ditolak" ? "Ditolak" : e.approvalStatus === "riwayat" ? "Riwayat" : "");

export default async function CetakCashflowEkspedisi({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const [, sp] = await Promise.all([requireAnak("ekspedisi", "keuangan"), searchParams]);
  const to = sp.to && isDate(sp.to) ? sp.to : today();
  const rawFrom = sp.from && isDate(sp.from) ? sp.from : `${to.slice(0, 7)}-01`;
  const from = rawFrom < FLEET_START_DATE ? FLEET_START_DATE : rawFrom;
  const db = await getDb();
  const [expenses, vehicles, site, ringkas] = await Promise.all([
    listFleetExpenses({ from, to }),
    listFleetVehicles(),
    getSettings(),
    db.all<{ setoran: number; pinjamanIb: number; pinjamanLain: number; pendapatan: number; keluar: number; bayarHutang: number }>(sql`
      select
        (select coalesce(sum(amount), 0) from ops_fleet_cash where kind = 'setoran') setoran,
        (select coalesce(sum(amount), 0) from ops_fleet_cash where kind = 'pinjaman_ib') pinjamanIb,
        (select coalesce(sum(amount), 0) from ops_fleet_cash where kind = 'pinjaman_lain') pinjamanLain,
        (select coalesce(sum(p.amount), 0) from ops_uditch_debt_payments p join ops_uditch_debts d on d.id = p.debt_id where d.unit = 'ekspedisi' and p.account = 'dana_cepi') bayarHutang,
        (select coalesce(sum(total), 0) from ops_fleet_expenses where fund = 'cepi' and kind = 'pendapatan'
          and (approval_status is null or approval_status in ('ok', 'disetujui')) and coalesce(payment, '') not like 'belum%') pendapatan,
        (select coalesce(sum(total), 0) from ops_fleet_expenses where fund = 'cepi' and kind not in ('sewa', 'pendapatan')
          and (approval_status is null or approval_status in ('ok', 'disetujui'))) keluar`),
  ]);
  const plate = new Map(vehicles.map((v) => [v.id, v.tag ? `${v.plate} · ${v.tag}` : v.plate || v.name]));
  const mobil = (e: FleetExpenseRow) => (e.vehicleId && plate.get(e.vehicleId)) || e.vehicleLabel || "(tanpa mobil)";
  const rows = [...expenses].sort((a, b) => a.entryDate.localeCompare(b.entryDate) || (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  const hitung = rows.filter(counted);
  const pendapatan = hitung.filter((e) => isIncome(e.kind)).reduce((s, e) => s + e.total, 0);
  const biaya = hitung.filter((e) => !isIncome(e.kind)).reduce((s, e) => s + e.total, 0);
  const perJenis = EXPENSE_KINDS.map((k) => ({ label: k.label, total: hitung.filter((e) => e.kind === k.key).reduce((s, e) => s + e.total, 0) })).filter((k) => k.total);
  const sum = (list: FleetExpenseRow[], kinds: string[]) => list.filter((e) => kinds.includes(e.kind)).reduce((s, e) => s + e.total, 0);
  const groups = new Map<string, FleetExpenseRow[]>();
  for (const e of hitung) groups.set(mobil(e), [...(groups.get(mobil(e)) ?? []), e]);
  const rekap = [...groups.entries()].map(([nama, list]) => {
    const masuk = list.filter((e) => isIncome(e.kind)).reduce((s, e) => s + e.total, 0);
    const keluar = list.filter((e) => !isIncome(e.kind)).reduce((s, e) => s + e.total, 0);
    const solar = sum(list, ["solar"]), jalan = sum(list, ["uangjalan"]), tol = sum(list, ["etoll"]), servis = sum(list, ["servis", "tambahan"]), part = sum(list, ["part", "oli", "ban"]);
    return { nama, rit: list.filter((e) => e.kind === "sewa").length, masuk, solar, jalan, tol, servis, part, lain: keluar - solar - jalan - tol - servis - part, keluar };
  }).sort((a, b) => b.keluar - a.keluar);
  const tot = (k: keyof (typeof rekap)[number]) => rekap.reduce((s, r) => s + (r[k] as number), 0);
  const r = ringkas[0] ?? { setoran: 0, pinjamanIb: 0, pinjamanLain: 0, pendapatan: 0, keluar: 0, bayarHutang: 0 };
  const danaMasuk = r.setoran + r.pinjamanIb + r.pinjamanLain + r.pendapatan;
  const saldo = danaMasuk - r.keluar - r.bayarHutang;

  return (
    <PrintDoc site={site} title="CASHFLOW EKSPEDISI" subtitle={`${tglPanjang(from)} – ${tglPanjang(to)}`} back="/anak-usaha/biaya-armada">
      <style>{`@page { size: A4 landscape; margin: 10mm; } .print-page { max-width: 297mm; min-height: 0; font-size: 11.5px; } .cf-table { width: 100%; border-collapse: collapse; font-size: 11px; } .cf-table th, .cf-table td { padding: 4px 6px; border-bottom: 1px solid #ddd; vertical-align: top; } .cf-table th { background: #eef2fa; color: var(--biru-tua); text-align: left; font-size: 11px; } .cf-table .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; } .cf-table tr { break-inside: avoid; } .cf-table tfoot td { font-size: 11px; font-weight: 700; border-top: 1.5px solid var(--biru-tua); background: #f6f8fc; } .cf-h { font-size: 13px; color: var(--biru-tua); margin: 4px 0; } .cf-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; } .cf-filter { display: flex; gap: 8px; align-items: end; flex-wrap: wrap; }`}</style>
      <form className="cf-filter no-print" method="get">
        <label>Dari <input type="date" name="from" defaultValue={from} /></label>
        <label>Sampai <input type="date" name="to" defaultValue={to} /></label>
        <button className="btn btn-ghost btn-sm" type="submit">Tampilkan</button>
      </form>
      <div className="cf-grid">
        <section>
          <h2 className="cf-h">Ringkasan periode</h2>
          <table className="cf-table">
            <tbody>
              <tr><td>Pendapatan (sewa + pendapatan lain)</td><td className="n">{idr(pendapatan)}</td></tr>
              {perJenis.map((k) => <tr key={k.label}><td style={{ paddingLeft: 18 }}>{k.label}</td><td className="n">{idr(k.total)}</td></tr>)}
              <tr><td>Total biaya</td><td className="n">{idr(biaya)}</td></tr>
            </tbody>
            <tfoot><tr><td>KEUNTUNGAN (pendapatan − biaya)</td><td className="n">{idr(pendapatan - biaya)}</td></tr></tfoot>
          </table>
        </section>
        <section>
          <h2 className="cf-h">Dana Cepi — posisi saat dicetak (semua periode)</h2>
          <table className="cf-table">
            <tbody>
              <tr><td>Setoran kantor</td><td className="n">{idr(r.setoran)}</td></tr>
              <tr><td>Pinjaman IB</td><td className="n">{idr(r.pinjamanIb)}</td></tr>
              <tr><td>Pinjaman lain</td><td className="n">{idr(r.pinjamanLain)}</td></tr>
              <tr><td>Pendapatan lain dipegang Cepi</td><td className="n">{idr(r.pendapatan)}</td></tr>
              <tr><td>Biaya mobil (Dana Cepi)</td><td className="n">({idr(r.keluar)})</td></tr>
              {r.bayarHutang ? <tr><td>Bayar hutang dari Dana Cepi</td><td className="n">({idr(r.bayarHutang)})</td></tr> : null}
            </tbody>
            <tfoot><tr><td>SALDO DANA CEPI</td><td className="n">{idr(saldo)}</td></tr></tfoot>
          </table>
        </section>
      </div>

      <section>
        <h2 className="cf-h">Rekap per mobil</h2>
        <table className="cf-table">
          <thead><tr><th>No</th><th>Mobil</th><th className="n">Rit</th><th className="n">Pendapatan</th><th className="n">Solar</th><th className="n">Uang jalan</th><th className="n">Tol</th><th className="n">Jasa servis</th><th className="n">Sparepart</th><th className="n">Lain-lain</th><th className="n">Total biaya</th><th className="n">Keuntungan</th></tr></thead>
          <tbody>
            {rekap.length ? rekap.map((x, i) => (
              <tr key={x.nama}><td>{i + 1}</td><td>{x.nama}</td><td className="n">{x.rit || "-"}</td><td className="n">{idr(x.masuk)}</td><td className="n">{idr(x.solar)}</td><td className="n">{idr(x.jalan)}</td><td className="n">{idr(x.tol)}</td><td className="n">{idr(x.servis)}</td><td className="n">{idr(x.part)}</td><td className="n">{idr(x.lain)}</td><td className="n">{idr(x.keluar)}</td><td className="n">{x.masuk ? idr(x.masuk - x.keluar) : "-"}</td></tr>
            )) : <tr><td colSpan={12}>Tidak ada catatan pada periode ini.</td></tr>}
          </tbody>
          <tfoot><tr><td /><td>TOTAL</td><td className="n">{tot("rit") || "-"}</td><td className="n">{idr(tot("masuk"))}</td><td className="n">{idr(tot("solar"))}</td><td className="n">{idr(tot("jalan"))}</td><td className="n">{idr(tot("tol"))}</td><td className="n">{idr(tot("servis"))}</td><td className="n">{idr(tot("part"))}</td><td className="n">{idr(tot("lain"))}</td><td className="n">{idr(tot("keluar"))}</td><td className="n">{idr(tot("masuk") - tot("keluar"))}</td></tr></tfoot>
        </table>
      </section>

      <section>
        <h2 className="cf-h">Rincian transaksi — {rows.length.toLocaleString("id-ID")} baris</h2>
        <table className="cf-table">
          <thead><tr><th>No</th><th>Tanggal</th><th>Mobil / sopir</th><th>Jenis</th><th>Uraian</th><th>Toko / tujuan / bayar</th><th>Dana</th><th className="n">Masuk</th><th className="n">Keluar</th><th>Ket.</th></tr></thead>
          <tbody>
            {rows.length ? rows.map((e, i) => (
              <tr key={e.id}>
                <td>{i + 1}</td><td>{tgl(e.entryDate)}</td><td>{[mobil(e), e.driverName].filter(Boolean).join(" · ")}</td>
                <td>{FLEET_KIND_BY_KEY[e.kind as keyof typeof FLEET_KIND_BY_KEY]?.label ?? e.kind}</td>
                <td>{[e.subcategory, e.item, e.party, e.note].filter(Boolean).join(" · ")}</td>
                <td>{[e.place, e.mechanic, e.shop, e.destination, e.payment].filter(Boolean).join(" · ")}</td>
                <td>{FLEET_FUNDS.find((f) => f.key === e.fund)?.label ?? e.fund}</td>
                <td className="n">{isIncome(e.kind) ? idr(e.total) : ""}</td><td className="n">{isIncome(e.kind) ? "" : idr(e.total)}</td><td>{statusText(e)}</td>
              </tr>
            )) : <tr><td colSpan={10}>Tidak ada transaksi pada periode ini.</td></tr>}
          </tbody>
          <tfoot><tr><td colSpan={7}>JUMLAH (yang dihitung)</td><td className="n">{idr(pendapatan)}</td><td className="n">{idr(biaya)}</td><td /></tr></tfoot>
        </table>
      </section>

      <p className="print-note">Draf menunggu ACC, ditolak, dan riwayat tidak dihitung di ringkasan, rekap, dan jumlah (tetap tampil di rincian dengan keterangannya). Dana Cepi dihitung dari seluruh catatan sampai hari ini, tidak terbatas periode.</p>
      <Sign labels={["Dibuat oleh\n(PIC Kendaraan)", "Diperiksa\n(Keuangan)", "Mengetahui\n(Pimpinan)"]} />
    </PrintDoc>
  );
}
