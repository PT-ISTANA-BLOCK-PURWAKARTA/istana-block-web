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
import { guessIbnService, IBN_ACCOUNT_LABEL, IBN_ACCOUNTS, IBN_AKUN, IBN_PICS, IBN_SERVICE_KIND_LABEL, IBN_SERVICE_KINDS, IBN_VEHICLES, ibnAkunLabel, ibnHeadline, ibnPerAkun } from "@/lib/ops/ibnCash";
import { can } from "@/lib/roles";
import { deleteIbnEntry, updateIbnEntry } from "./actions";

export const metadata = { title: "Buku Kas IBN" };
export const dynamic = "force-dynamic";

type Tab = "transaksi" | "service" | "akun" | "bulan";
const TABS: [Tab, string][] = [["transaksi", "Transaksi"], ["service", "Service per mobil"], ["akun", "Per akun"], ["bulan", "Per bulan"]];
const monthText = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" });
const LIMIT = 1500;

export default async function BukuKasIbn({ searchParams }: { searchParams: Promise<{ tab?: string; from?: string; to?: string; arah?: string; akun?: string; q?: string; service?: string; mobil?: string; bulan?: string; ubah?: string; ok?: string }> }) {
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
  const monthPick = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.bulan ?? "") ? sp.bulan! : "";
  const monthEnd = monthPick ? new Date(Date.UTC(Number(monthPick.slice(0, 4)), Number(monthPick.slice(5, 7)), 0)).toISOString().slice(0, 10) : "";
  const from = monthPick ? `${monthPick}-01` : isDate(sp.from) ? sp.from : presets[0].from;
  const to = monthPick ? monthEnd : isDate(sp.to) ? sp.to : presets[0].to;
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
  const qs = (p: Record<string, string | undefined>) => { const u = new URLSearchParams(); for (const [k, v] of Object.entries({ tab, from, to, arah: sp.arah, akun: sp.akun, q: sp.q, service: sp.service, mobil: sp.mobil, ...p })) if (v) u.set(k, v); return `?${u}`; };
  const months = [...new Set(period.map((e) => e.entryDate.slice(0, 7)))].sort();
  // Service per mobil (akun 5-203): mobil / jenis biaya / TF ke tersimpan di baris; data lama ditebak dari keterangan.
  const svcAll = everything.filter((e) => e.akun === "5-203" && e.direction === "keluar");
  const svcTotal = svcAll.reduce((s, e) => s + e.total, 0);
  const svcRows = period.filter((e) => e.akun === "5-203" && e.direction === "keluar").map((e) => { const g = guessIbnService(`${e.item} ${e.party ?? ""}`); return { ...e, car: e.vehicle || g.vehicle, kind: e.serviceKind || g.serviceKind, to: e.repairer ?? g.repairer }; });
  const svcPerCar = IBN_VEHICLES.map((v) => { const l = svcRows.filter((e) => e.car === v); const sm = (k: string) => l.filter((e) => e.kind === k).reduce((s, e) => s + e.total, 0); return { v, n: l.length, jasa: sm("jasa"), belanja: sm("belanja"), campuran: sm("campuran"), total: l.reduce((s, e) => s + e.total, 0) }; }).filter((x) => x.n);
  const svcLog = svcRows.filter((e) => !sp.mobil || e.car === sp.mobil).slice().reverse();
  const svcPerMonth = [...new Set(svcAll.map((e) => e.entryDate.slice(0, 7)))].sort().map((m) => ({ m, total: svcAll.filter((e) => e.entryDate.startsWith(m)).reduce((s, e) => s + e.total, 0) }));
  const periodText = `${zDate(from)} – ${zDate(to > t ? t : to)}`;

  return (
    <ZahirPage title="Buku Kas IBN" sub="CV. Istana Bangun Nusantara (PIC Lina): uang masuk & keluar per akun IBN — terpisah dari U-Ditch." hub="/anak-usaha/menu/ibn" actions={<>
      {canEdit && <Link href="/anak-usaha/ibn/kas?jenis=keluar" className="btn btn-primary btn-sm">+ Kas Keluar</Link>}
      {canEdit && <Link href="/anak-usaha/ibn/kas?jenis=masuk" className="btn btn-blue btn-sm">+ Kas Masuk</Link>}
      {canEdit && <Link href="/anak-usaha/ibn/tarik" className="btn btn-ghost btn-sm">⇄ Tarik tunai</Link>}
      <Link href={`/anak-usaha/ibn?tab=service&from=2025-01-01&to=${Number(t.slice(0, 4)) + 1}-12-31`} className="btn btn-ghost btn-sm" style={{ background: "#eaf7dc" }}>Service keseluruhan (untuk cetak)</Link>
      <PrintButton label="Cetak / PDF" />
    </>}>
      <div className="no-print">
        {sp.ok && <p className="alert alert-ok">{sp.ok === "tarik" ? "Tarik tunai tercatat: Rekening IBN keluar, Kas IBN masuk." : "Tersimpan."}</p>}
        <form method="get" className="filter-bar">
          <input type="hidden" name="tab" value={tab} />
          <div className="field"><label htmlFor="i-f">Dari</label><input id="i-f" type="date" name="from" defaultValue={from} /></div>
          <div className="field"><label htmlFor="i-t">Sampai</label><input id="i-t" type="date" name="to" defaultValue={to} /></div>
          <div className="field"><label htmlFor="i-m">Pilih bulan</label><input id="i-m" type="month" name="bulan" defaultValue={monthPick} /></div>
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
                {editing.akun === "5-203" && (() => { const g = guessIbnService(`${editing.item} ${editing.party ?? ""}`); return <>
                  <div className="field"><label htmlFor="e-v">Mobil (log service)</label><select id="e-v" name="vehicle" defaultValue={editing.vehicle ?? g.vehicle}>{IBN_VEHICLES.map((v) => <option key={v}>{v}</option>)}</select></div>
                  <div className="field"><label htmlFor="e-j">Jenis biaya</label><select id="e-j" name="serviceKind" defaultValue={editing.serviceKind ?? g.serviceKind}>{IBN_SERVICE_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select></div>
                  <div className="field"><label htmlFor="e-r">Dibayar / TF ke (bengkel, montir, PIC repair)</label><input id="e-r" name="repairer" defaultValue={editing.repairer ?? g.repairer ?? ""} maxLength={120} /></div>
                </>; })()}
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
          { label: "Total service IBN (keseluruhan)", value: zn(svcTotal, true), sub: `${svcAll.length} transaksi · periode ini ${zn(h.service, true)}`, tone: "ok" as const },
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

        {tab === "service" && (
          <>
            <h3 className="zf-h3">Service per mobil (akun 5-203)</h3>
            <table className="zf-table">
              <thead><tr><th>Mobil</th><th className="num">Jasa perbaikan</th><th className="num">Belanja sparepart</th><th className="num">Campuran</th><th className="num">Total service</th><th className="num">Trx</th></tr></thead>
              <tbody>{svcPerCar.map((x) => <tr key={x.v}><td><Link href={qs({ tab: "service", mobil: sp.mobil === x.v ? undefined : x.v })}><b>{x.v}</b></Link></td><td className="num">{x.jasa ? zn(x.jasa) : "-"}</td><td className="num">{x.belanja ? zn(x.belanja) : "-"}</td><td className="num">{x.campuran ? zn(x.campuran) : "-"}</td><td className="num"><b>{zn(x.total)}</b></td><td className="num">{x.n}</td></tr>)}{!svcPerCar.length && <tr><td colSpan={6}>Belum ada biaya service pada periode ini.</td></tr>}</tbody>
              <tfoot><tr className="zf-total"><td>Total</td>{(["jasa", "belanja", "campuran", "total"] as const).map((k) => <td key={k} className="num">{zn(svcPerCar.reduce((s, x) => s + x[k], 0), true)}</td>)}<td className="num">{svcRows.length}</td></tr></tfoot>
            </table>
            <h3 className="zf-h3">Log service{sp.mobil ? ` — ${sp.mobil}` : ""}</h3>
            <p className="no-print small">{["", ...IBN_VEHICLES].map((v) => <Link key={v || "semua"} href={qs({ tab: "service", mobil: v || undefined })} className={`btn btn-ghost btn-sm${(sp.mobil ?? "") === v ? " is-on" : ""}`} style={{ marginRight: 6 }}>{v || "Semua mobil"}</Link>)}</p>
            <table className="zf-table">
              <colgroup><col style={{ width: 84 }} /><col style={{ width: 80 }} /><col style={{ width: "38%" }} /><col style={{ width: 80 }} /><col style={{ width: "18%" }} /><col style={{ width: 110 }} />{canEdit && <col className="no-print" style={{ width: 60 }} />}</colgroup>
              <thead><tr><th className="zf-c-date">Tanggal</th><th>Mobil</th><th>Keterangan perbaikan</th><th>Jenis</th><th>TF ke / PIC repair</th><th className="num">Biaya</th>{canEdit && <th className="no-print" />}</tr></thead>
              <tbody>{svcLog.map((e) => (
                <tr key={e.id}>
                  <td className="nowrap">{zDate(e.entryDate)}</td><td><b>{e.car}</b></td>
                  <td>{e.item}{e.note && <em className="zf-sub">{e.note}</em>}</td>
                  <td className="small">{IBN_SERVICE_KIND_LABEL[e.kind] ?? e.kind}</td>
                  <td className="small">{e.to || <span className="muted">-</span>}{(e.party || e.pic) && <div className="muted">{[e.party, e.pic].filter(Boolean).join(" · ")}</div>}</td>
                  <td className="num">{zn(e.total)}</td>
                  {canEdit && <td className="nowrap small no-print">{(!e.sourceKey || e.sourceKey.startsWith("cf2026:")) && <Link href={qs({ tab: "service", ubah: e.id })}>Ubah</Link>}</td>}
                </tr>
              ))}{!svcLog.length && <tr><td colSpan={7}>Tidak ada log service.</td></tr>}</tbody>
            </table>
            <h3 className="zf-h3">Service per bulan (keseluruhan)</h3>
            <table className="zf-table">
              <thead><tr><th>Bulan</th><th className="num">Total service</th></tr></thead>
              <tbody>{svcPerMonth.map((x) => <tr key={x.m}><td><Link href={qs({ tab: "service", bulan: x.m })}>{monthText(x.m)}</Link></td><td className="num">{zn(x.total)}</td></tr>)}</tbody>
              <tfoot><tr className="zf-total"><td>Total keseluruhan</td><td className="num">{zn(svcTotal, true)}</td></tr></tfoot>
            </table>
            <p className="small muted">Mobil, jenis biaya, dan &quot;TF ke&quot; data lama ditebak dari keterangan Excel — klik Ubah untuk membetulkan. &quot;Campuran&quot; = jasa + barang dalam satu nota.</p>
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
