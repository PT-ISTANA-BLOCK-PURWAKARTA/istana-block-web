// Buku Kas IBN (CV. Istana Bangun Nusantara), terpisah dari Proyek U-Ditch (permintaan pemilik 01/12/2026).
// Tab: Transaksi (buku kas dengan saldo berjalan, seperti Excel LAPORAN KEUANGAN CV IBN), Per akun, Per bulan.
import Link from "next/link";
import { asc } from "drizzle-orm";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { ActionButton } from "@/components/erp/ActionButton";
import { PrintButton } from "@/components/erp/PrintButton";
import { ZahirForm, zDate, zn } from "@/components/erp/report/ZahirForm";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { Kpis } from "@/components/erp/ui";
import { getDb, schema } from "@/db";
import { requireAnak } from "@/lib/auth";
import { isDate, today } from "@/lib/erp/util";
import { IBN_ACCOUNT_LABEL, IBN_ACCOUNTS, IBN_AKUN, IBN_PICS, ibnAkunLabel, ibnHeadline, ibnPerAkun } from "@/lib/ops/ibnCash";
import { can } from "@/lib/roles";
import { deleteIbnEntry, updateIbnEntry } from "./actions";

export const metadata = { title: "Buku Kas IBN" };
export const dynamic = "force-dynamic";

type Tab = "transaksi" | "akun" | "bulan";
const TABS: [Tab, string][] = [["transaksi", "Transaksi"], ["akun", "Per akun"], ["bulan", "Per bulan"]];
const monthText = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" });
const LIMIT = 1500;

export default async function BukuKasIbn({ searchParams }: { searchParams: Promise<{ tab?: string; from?: string; to?: string; arah?: string; akun?: string; q?: string; service?: string; ubah?: string; ok?: string }> }) {
  const user = await requireAnak("uditch", "keuangan");
  const canEdit = can(user.roles, "keuangan") || can(user.roles, "uditch");
  const sp = await searchParams;
  const tab: Tab = (TABS.map((x) => x[0]) as string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "transaksi";
  const t = today();
  const presets = [
    { label: "Bulan ini", from: `${t.slice(0, 7)}-01`, to: t },
    { label: "Bulan lalu", from: new Date(Date.UTC(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 2, 1)).toISOString().slice(0, 10), to: new Date(Date.UTC(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1, 0)).toISOString().slice(0, 10) },
    { label: "Tahun ini", from: `${t.slice(0, 4)}-01-01`, to: t },
    { label: "Semua", from: "2025-01-01", to: `${Number(t.slice(0, 4)) + 1}-12-31` },
  ];
  const from = isDate(sp.from) ? sp.from : presets[0].from;
  const to = isDate(sp.to) ? sp.to : presets[0].to;
  const db = await getDb();
  // Saldo berjalan dihitung dari seluruh buku kas (urut tanggal, lalu urutan baris), lalu disaring untuk ditampilkan.
  const everything = (await db.select().from(schema.ibnCash).orderBy(asc(schema.ibnCash.entryDate), asc(schema.ibnCash.sort), asc(schema.ibnCash.createdAt)))
    .map((e) => ({ ...e, total: Number(e.total ?? 0) }));
  let run = 0;
  const withSaldo = everything.map((e) => { run += e.direction === "masuk" ? e.total : -e.total; return { ...e, saldo: run }; });
  const saldoAkhir = run;
  const before = withSaldo.filter((e) => e.entryDate < from);
  const saldoAwal = before.length ? before[before.length - 1].saldo : 0;
  const period = withSaldo.filter((e) => e.entryDate >= from && e.entryDate <= to);
  const q = (sp.q ?? "").toLowerCase().trim();
  const list = period.filter((e) => (!sp.arah || e.direction === sp.arah) && (!sp.akun || (sp.akun === "-" ? !e.akun : e.akun === sp.akun)) && (!sp.service || e.service) && (!q || `${e.item} ${e.party ?? ""} ${e.note ?? ""} ${e.pic ?? ""}`.toLowerCase().includes(q)));
  const filtered = Boolean(sp.arah || sp.akun || sp.service || q);
  const h = ibnHeadline(period);
  const editing = sp.ubah ? withSaldo.find((e) => e.id === sp.ubah) : undefined;
  const qs = (p: Record<string, string | undefined>) => { const u = new URLSearchParams(); for (const [k, v] of Object.entries({ tab, from, to, arah: sp.arah, akun: sp.akun, q: sp.q, service: sp.service, ...p })) if (v) u.set(k, v); return `?${u}`; };
  const months = [...new Set(period.map((e) => e.entryDate.slice(0, 7)))].sort();
  const periodText = `${zDate(from)} – ${zDate(to > t ? t : to)}`;

  return (
    <ZahirPage title="Buku Kas IBN" sub="CV. Istana Bangun Nusantara (PIC Lina): uang masuk & keluar per akun IBN — terpisah dari U-Ditch." hub="/anak-usaha/menu/ibn" actions={<>
      {canEdit && <Link href="/anak-usaha/ibn/kas?jenis=keluar" className="btn btn-primary btn-sm">+ Kas Keluar</Link>}
      {canEdit && <Link href="/anak-usaha/ibn/kas?jenis=masuk" className="btn btn-blue btn-sm">+ Kas Masuk</Link>}
      {canEdit && <Link href="/anak-usaha/ibn/tarik" className="btn btn-ghost btn-sm">⇄ Tarik tunai</Link>}
      <PrintButton label="Cetak / PDF" />
    </>}>
      <div className="no-print">
        {sp.ok && <p className="alert alert-ok">{sp.ok === "tarik" ? "Tarik tunai tercatat: Rekening IBN keluar, Kas IBN masuk." : "Tersimpan."}</p>}
        <form method="get" className="filter-bar">
          <input type="hidden" name="tab" value={tab} />
          <div className="field"><label htmlFor="i-f">Dari</label><input id="i-f" type="date" name="from" defaultValue={from} /></div>
          <div className="field"><label htmlFor="i-t">Sampai</label><input id="i-t" type="date" name="to" defaultValue={to} /></div>
          {tab === "transaksi" && <>
            <div className="field"><label htmlFor="i-d">Arah</label><select id="i-d" name="arah" defaultValue={sp.arah ?? ""}><option value="">Semua</option><option value="masuk">Masuk</option><option value="keluar">Keluar</option></select></div>
            <div className="field"><label htmlFor="i-k">Akun</label><select id="i-k" name="akun" defaultValue={sp.akun ?? ""}><option value="">Semua</option><option value="-">Belum ada akun</option>{IBN_AKUN.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.label}</option>)}</select></div>
            <div className="field"><label htmlFor="i-s">Uang service</label><select id="i-s" name="service" defaultValue={sp.service ?? ""}><option value="">Semua</option><option value="1">Hanya baris hijau (service)</option></select></div>
            <div className="field grow"><label htmlFor="i-q">Cari</label><input id="i-q" name="q" defaultValue={sp.q} placeholder="sopir, barang, keterangan…" /></div>
          </>}
          <button className="btn btn-blue btn-sm">Tampilkan</button>
          {presets.map((p) => <Link key={p.label} href={qs({ from: p.from, to: p.to })} className={`btn btn-ghost btn-sm${p.from === from && p.to === to ? " is-on" : ""}`}>{p.label}</Link>)}
        </form>
        <nav className="zt-tabs">{TABS.map(([k, l]) => <Link key={k} href={qs({ tab: k })} aria-current={k === tab ? "page" : undefined}>{l}</Link>)}</nav>
        {canEdit && editing && (
          <section className="zd-card" style={{ marginBottom: 16 }}>
            <h2>Ubah transaksi</h2>
            {editing.sourceKey && !editing.sourceKey.startsWith("cf2026:") && !editing.sourceKey.startsWith("tarik:") ? <p className="small muted">Baris ini otomatis dari invoice / bahan baku IBN — ubah dari sumbernya.</p> : (
              <ActionForm action={updateIbnEntry} className="form-grid">
                <input type="hidden" name="id" value={editing.id} />
                <input type="hidden" name="back" value={`/anak-usaha/ibn${qs({ ubah: undefined })}`} />
                <div className="field"><label htmlFor="e-d">Tanggal</label><input id="e-d" type="date" name="date" defaultValue={editing.entryDate} required /></div>
                <div className="field"><label htmlFor="e-a">Arah</label><select id="e-a" name="direction" defaultValue={editing.direction}><option value="masuk">Masuk</option><option value="keluar">Keluar</option></select></div>
                <div className="field full"><label htmlFor="e-k">Akun</label><select id="e-k" name="akun" defaultValue={editing.akun ?? ""}><option value="">Belum ada akun</option>{IBN_AKUN.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.label}</option>)}</select></div>
                <div className="field full"><label htmlFor="e-i">Keterangan</label><input id="e-i" name="item" defaultValue={editing.item} maxLength={300} required /></div>
                <div className="field"><label htmlFor="e-p">Nama (penerima / pemberi)</label><input id="e-p" name="party" defaultValue={editing.party ?? ""} maxLength={160} /></div>
                <div className="field"><label htmlFor="e-c">PIC</label><select id="e-c" name="pic" defaultValue={editing.pic ?? ""}><option value="">-</option>{IBN_PICS.map((p) => <option key={p}>{p}</option>)}</select></div>
                <div className="field"><label htmlFor="e-t">Nilai (Rp)</label><input id="e-t" name="total" inputMode="numeric" defaultValue={editing.total.toLocaleString("id-ID")} required /></div>
                <div className="field full"><label htmlFor="e-n">Catatan</label><input id="e-n" name="note" defaultValue={editing.note ?? ""} maxLength={300} /></div>
                <div className="field full" style={{ display: "flex", gap: 8 }}><SubmitButton className="btn btn-blue btn-sm" pendingText="Menyimpan…">Simpan</SubmitButton><Link href={qs({ ubah: undefined })} className="btn btn-ghost btn-sm">Batal</Link></div>
              </ActionForm>
            )}
          </section>
        )}
      </div>

      <ZahirForm company="CV. Istana Bangun Nusantara" title={`Buku Kas IBN — ${TABS.find((x) => x[0] === tab)![1]}`} period={periodText}>
        <Kpis items={[
          { label: "Saldo awal periode", value: zn(saldoAwal, true) },
          { label: "Uang masuk", value: zn(h.masuk, true), sub: `pendapatan ${zn(h.pendapatan, true)}` },
          { label: "Uang keluar", value: zn(h.keluar, true), sub: `beban ${zn(h.beban, true)} · service ${zn(h.service, true)}` },
          { label: "Saldo akhir periode", value: zn(saldoAwal + h.masuk - h.keluar, true), tone: saldoAwal + h.masuk - h.keluar < 0 ? "bad" : "ok" },
          ...IBN_ACCOUNTS.map((a) => { const s = everything.filter((e) => e.account === a.key).reduce((t, e) => t + (e.direction === "masuk" ? e.total : -e.total), 0); return { label: `Saldo ${a.label} sekarang`, value: zn(s, true), tone: (s < 0 ? "bad" : "ok") as "bad" | "ok" }; }),
          { label: "Saldo total IBN", value: zn(saldoAkhir, true), tone: saldoAkhir < 0 ? "bad" : "ok" },
          ...(h.tanpaAkun ? [{ label: "Belum ada akun", value: `${h.tanpaAkun} baris`, tone: "warn" as const }] : []),
        ]} />

        {tab === "transaksi" && (
          <>
            <h3 className="zf-h3">Transaksi ({list.length.toLocaleString("id-ID")}){list.length > LIMIT ? ` — ${LIMIT.toLocaleString("id-ID")} pertama, persempit filter` : ""}</h3>
            <table className="zf-table">
              {/* Lebar kolom tetap: teks transaksi panjang tanpa spasi (UJ+RIT+PENGELUARAN…) dipotong, tidak menimpa kolom Akun. */}
              <colgroup><col style={{ width: 84 }} /><col style={{ width: "34%" }} /><col style={{ width: "24%" }} /><col style={{ width: "10%" }} /><col style={{ width: 110 }} /><col style={{ width: 110 }} />{!filtered && <col style={{ width: 120 }} />}{canEdit && <col className="no-print" style={{ width: 96 }} />}</colgroup>
              <thead><tr><th className="zf-c-date">Tanggal</th><th>Transaksi</th><th>Akun</th><th>Nama / PIC</th><th className="num">Masuk</th><th className="num">Keluar</th>{!filtered && <th className="num">Saldo</th>}{canEdit && <th className="no-print" />}</tr></thead>
              <tbody>
                {!filtered && <tr><td className="nowrap">{zDate(from)}</td><td colSpan={4}><i>Saldo awal</i></td><td /><td className="num">{zn(saldoAwal, true)}</td>{canEdit && <td className="no-print" />}</tr>}
                {list.slice(0, LIMIT).map((e) => (
                  <tr key={e.id} style={e.service ? { background: "#eaf7dc" } : undefined}>
                    <td className="nowrap">{zDate(e.entryDate)}</td>
                    <td>{e.item}{e.note && <em className="zf-sub">{e.note}</em>}</td>
                    <td className="small">{e.akun ? ibnAkunLabel(e.akun) : <span className="text-bahaya">belum</span>}</td>
                    <td className="small">{[e.party, e.pic].filter(Boolean).join(" · ")}{e.account !== "kas_ibn" && <div className="muted">{IBN_ACCOUNT_LABEL[e.account] ?? e.account}</div>}</td>
                    <td className="num">{e.direction === "masuk" ? zn(e.total) : ""}</td>
                    <td className="num">{e.direction === "keluar" ? zn(e.total) : ""}</td>
                    {!filtered && <td className="num">{zn(e.saldo, true)}</td>}
                    {canEdit && <td className="nowrap small no-print">{(!e.sourceKey || e.sourceKey.startsWith("cf2026:") || e.sourceKey.startsWith("tarik:")) && <><Link href={qs({ ubah: e.id })}>Ubah</Link> <ActionButton action={deleteIbnEntry.bind(null, e.id)} label="Hapus" confirmText={`Hapus transaksi ${e.item}?`} className="link-btn" /></>}</td>}
                  </tr>
                ))}
                {!list.length && <tr><td colSpan={8}>Tidak ada transaksi pada periode ini.</td></tr>}
              </tbody>
              <tfoot><tr className="zf-total"><td colSpan={4}>Jumlah</td><td className="num">{zn(list.filter((e) => e.direction === "masuk").reduce((s, e) => s + e.total, 0), true)}</td><td className="num">{zn(list.filter((e) => e.direction === "keluar").reduce((s, e) => s + e.total, 0), true)}</td>{!filtered && <td className="num">{zn(saldoAwal + h.masuk - h.keluar, true)}</td>}{canEdit && <td className="no-print" />}</tr></tfoot>
            </table>
            <p className="small muted">Baris hijau = uang service kendaraan (ditandai hijau di Excel lama).</p>
          </>
        )}

        {tab === "akun" && (
          <>
            <h3 className="zf-h3">Per akun</h3>
            <table className="zf-table">
              <thead><tr><th>Akun</th><th>Kelompok</th><th className="num">Masuk</th><th className="num">Keluar</th><th className="num">Trx</th></tr></thead>
              <tbody>{ibnPerAkun(period).map((a) => <tr key={a.code}><td><Link href={qs({ tab: "transaksi", akun: a.code })}><b>{a.code}</b> {a.label}</Link></td><td className="small">{a.group}</td><td className="num">{a.masuk ? zn(a.masuk) : "-"}</td><td className="num">{a.keluar ? zn(a.keluar) : "-"}</td><td className="num">{a.n}</td></tr>)}</tbody>
              <tfoot><tr className="zf-total"><td colSpan={2}>Jumlah</td><td className="num">{zn(h.masuk, true)}</td><td className="num">{zn(h.keluar, true)}</td><td className="num">{period.length}</td></tr></tfoot>
            </table>
          </>
        )}

        {tab === "bulan" && (
          <>
            <h3 className="zf-h3">Per bulan</h3>
            <table className="zf-table">
              <thead><tr><th>Bulan</th><th className="num">Uang masuk</th><th className="num">Pendapatan</th><th className="num">Uang keluar</th><th className="num">Beban</th><th className="num">Service</th><th className="num">Saldo akhir bulan</th></tr></thead>
              <tbody>{months.map((m) => {
                const rows = period.filter((e) => e.entryDate.startsWith(m));
                const mh = ibnHeadline(rows);
                const last = withSaldo.filter((e) => e.entryDate.slice(0, 7) <= m).at(-1);
                return <tr key={m}><td>{monthText(m)}</td><td className="num">{zn(mh.masuk)}</td><td className="num">{zn(mh.pendapatan)}</td><td className="num">{zn(mh.keluar)}</td><td className="num">{zn(mh.beban)}</td><td className="num">{zn(mh.service)}</td><td className="num">{zn(last?.saldo ?? 0, true)}</td></tr>;
              })}</tbody>
              <tfoot><tr className="zf-total"><td>Jumlah</td><td className="num">{zn(h.masuk, true)}</td><td className="num">{zn(h.pendapatan, true)}</td><td className="num">{zn(h.keluar, true)}</td><td className="num">{zn(h.beban, true)}</td><td className="num">{zn(h.service, true)}</td><td className="num">{zn(saldoAwal + h.masuk - h.keluar, true)}</td></tr></tfoot>
            </table>
          </>
        )}
      </ZahirForm>
    </ZahirPage>
  );
}
