import Link from "next/link";
import { and, desc, gte, inArray, sql } from "drizzle-orm";
import { Kpis } from "@/components/erp/ui";
import { getDb, schema } from "@/db";
import { addDays, today } from "@/lib/erp/util";
import { tanggal } from "@/lib/format";
import type { HitKind } from "@/lib/siteStats";

export const VISIT_RANGES = [7, 30, 90] as const;
const nf = (n: number) => n.toLocaleString("id-ID");
const hari = (day: string) => new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(`${day}T00:00:00+07:00`));
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : "-");

/** Pengunjung situs & klik kontak, dari hitungan harian site_stats (diisi VisitCounter lewat /api/kunjungan). */
export async function SiteVisits({ days }: { days: number }) {
  const { siteStats: t } = schema;
  const end = today();
  const from = addDays(end, -(days - 1));
  const sum = (kind: HitKind) => sql<number>`coalesce(sum(case when ${t.kind} = ${kind} then ${t.n} else 0 end), 0)`.mapWith(Number);
  const db = await getDb();
  const data = await Promise.all([
    db.select({ day: t.day, kind: t.kind, n: sql<number>`sum(${t.n})`.mapWith(Number) }).from(t).where(gte(t.day, from)).groupBy(t.day, t.kind),
    db.select({ path: t.path, seen: sum("lihat"), wa: sum("wa") }).from(t).where(and(gte(t.day, from), inArray(t.kind, ["lihat", "wa"]))).groupBy(t.path).orderBy(desc(sum("lihat"))).limit(10),
    db.select({ path: t.path, seen: sum("lihat"), wa: sum("wa") }).from(t).where(and(gte(t.day, from), inArray(t.kind, ["lihat", "wa"]))).groupBy(t.path).having(sql`${sum("wa")} > 0`).orderBy(desc(sum("wa"))).limit(10),
    db.select({ source: t.source, visitors: sum("pengunjung"), wa: sum("wa") }).from(t).where(and(gte(t.day, from), inArray(t.kind, ["pengunjung", "wa"]))).groupBy(t.source).orderBy(desc(sum("pengunjung"))),
  ]).catch((e) => { console.error("[SiteVisits]", e); return null; });
  if (!data) return <p className="alert" role="status">Hitungan pengunjung belum bisa dibaca. Coba muat ulang halaman.</p>;

  const [rows, pages, waPages, sources] = data;
  const of = (kind: HitKind, day?: string) => rows.filter((r) => r.kind === kind && (!day || r.day === day)).reduce((s, r) => s + r.n, 0);
  const total = { v: of("pengunjung"), back: of("kembali"), seen: of("lihat"), wa: of("wa"), other: of("telepon") + of("email") };
  const daily = Array.from({ length: days }, (_, i) => addDays(from, i)).map((day) => ({ day, v: of("pengunjung", day), wa: of("wa", day) }));
  const chart = (key: "v" | "wa", title: string, unit: string) => {
    const max = Math.max(1, ...daily.map((d) => d[key]));
    return (
      <figure className={`sv-chart sv-${key}`}>
        <figcaption>{title} <span>tertinggi {nf(Math.max(0, ...daily.map((d) => d[key])))}/hari</span></figcaption>
        <div className="sv-bars">
          {daily.map((d, i) => {
            const at = (i + 0.5) / days;
            return (
              // tabIndex: di HP, sentuh bar untuk melihat keterangannya
              <i key={d.day} tabIndex={0} role="img" aria-label={`${hari(d.day)}: ${nf(d[key])} ${unit}`}>
                <b style={{ height: `${(d[key] / max) * 100}%` }} />
                <span className={`sv-tip${at < 0.25 ? " kiri" : at > 0.75 ? " kanan" : ""}`} aria-hidden="true"><strong>{nf(d[key])} {unit}</strong>{hari(d.day)}</span>
              </i>
            );
          })}
        </div>
        <div className="sv-axis"><span>{tanggal(new Date(`${from}T00:00:00+07:00`))}</span><span>Hari ini</span></div>
      </figure>
    );
  };

  return (
    <section className="admin-card sv" aria-labelledby="sv-judul">
      <div className="card-head">
        <h2 id="sv-judul" style={{ fontSize: 19 }}>Pengunjung situs</h2>
        <nav className="seg" aria-label="Rentang waktu">
          {VISIT_RANGES.map((d) => <Link key={d} href={`/situs?hari=${d}`} scroll={false} aria-current={d === days ? "page" : undefined}>{d} hari</Link>)}
        </nav>
      </div>
      <Kpis items={[
        { label: "Pengunjung", value: nf(total.v), sub: `hari ini ${nf(of("pengunjung", end))}` },
        { label: "Klik WhatsApp", value: nf(total.wa), sub: `hari ini ${nf(of("wa", end))} · ${pct(total.wa, total.v)} dari pengunjung` },
        { label: "Pengunjung kembali", value: nf(total.back), sub: `${pct(total.back, total.v)} pernah datang sebelumnya` },
        { label: "Halaman dibuka", value: nf(total.seen), sub: `hari ini ${nf(of("lihat", end))}` },
        { label: "Klik telepon & email", value: nf(total.other), sub: "selain WhatsApp" },
      ]} />
      {total.seen === 0 ? <p className="muted">Belum ada kunjungan tercatat pada rentang ini. Hitungan mulai berjalan sejak fitur ini dipasang.</p> : (
        <>
          <div className="sv-duo">{chart("v", "Pengunjung per hari", "pengunjung")}{chart("wa", "Klik WhatsApp per hari", "klik WA")}</div>
          <div className="sv-tables">
            <table>
              <caption>Asal pengunjung</caption>
              <thead><tr><th>Asal</th><th className="num">Pengunjung</th><th className="num">Klik WA</th></tr></thead>
              <tbody>{sources.map((r) => <tr key={r.source}><td>{r.source}</td><td className="num">{nf(r.visitors)}</td><td className="num">{nf(r.wa)}</td></tr>)}</tbody>
            </table>
            <PageTable title="Halaman paling sering dibuka" rows={pages} />
            {waPages.length > 0 && <PageTable title="Halaman penghasil klik WhatsApp" rows={waPages} />}
          </div>
        </>
      )}
      <p className="small muted">Satu perangkat dihitung satu pengunjung per hari. Karyawan yang sedang masuk aplikasi dan robot tidak dihitung. Klik WhatsApp berarti tombol ditekan, belum tentu pesannya dikirim.</p>
    </section>
  );
}

function PageTable({ title, rows }: { title: string; rows: { path: string; seen: number; wa: number }[] }) {
  return (
    <table>
      <caption>{title}</caption>
      <thead><tr><th>Halaman</th><th className="num">Dibuka</th><th className="num">Klik WA</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.path}><td><Link href={r.path} target="_blank" prefetch={false}>{r.path === "/" ? "Beranda" : r.path}</Link></td><td className="num">{nf(r.seen)}</td><td className="num">{nf(r.wa)}</td></tr>)}</tbody>
    </table>
  );
}
