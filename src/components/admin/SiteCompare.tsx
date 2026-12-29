import { gte, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { today } from "@/lib/erp/util";
import { change, comparePeriod, METRICS, periodHistory, PERIODS, rangeText, startOf, shiftPeriod, toDays, waRate } from "@/lib/visitCompare";
import { SiteCompareDownload } from "./SiteCompareDownload";

const nf = (n: number) => n.toLocaleString("id-ID");
const pct = (r: number | null) => (r === null ? "-" : `${(r * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`);

function Delta({ now, before, known }: { now: number; before: number; known: boolean }) {
  if (!known) return <span className="muted">-</span>;
  const c = change(now, before);
  if (c === null) return <span className="muted">{now ? "dari 0" : "tetap"}</span>;
  if (c === 0) return <span className="muted">tetap</span>;
  return <span className={c > 0 ? "text-sukses" : "text-bahaya"}>{c > 0 ? "▲" : "▼"} {pct(Math.abs(c))}</span>;
}

/** Pengunjung: minggu, bulan, kuartal, dan tahun berjalan dibanding periode sebelumnya, sekaligus dalam satu layar. */
export async function SiteCompare() {
  const { siteStats: t } = schema;
  const end = today();
  const db = await getDb();
  const rows = await db.select({ day: t.day, kind: t.kind, n: sql<number>`sum(${t.n})`.mapWith(Number) }).from(t)
    .where(gte(t.day, shiftPeriod("tahun", startOf("tahun", end), -4))).groupBy(t.day, t.kind)
    .catch((e) => { console.error("[SiteCompare]", e); return null; });
  if (!rows) return <p className="alert" role="status">Perbandingan pengunjung belum bisa dibaca. Coba muat ulang halaman.</p>;
  const days = toDays(rows);

  return (
    <section className="admin-card sv" aria-labelledby="sc-judul">
      <div className="card-head">
        <h2 id="sc-judul" style={{ fontSize: 19 }}>Perbandingan pengunjung</h2>
        {days.length > 0 && <SiteCompareDownload days={days} today={end} />}
      </div>
      {days.length === 0 ? <p className="muted">Belum ada kunjungan tercatat.</p> : (
        <div className="sc-grid">
          {PERIODS.map(({ kind, now: nowLabel, before: beforeLabel, title, history }) => {
            const { now, before, data, nowPartial, first } = comparePeriod(days, kind, end);
            const past = periodHistory(days, kind, end, history);
            const known = data === "ada" && !nowPartial;
            return (
              <article key={kind} className="sc-card">
                <h3>{title}</h3>
                <p className="small muted">{rangeText(now.from, now.to)}<br />dibanding {rangeText(before.from, before.to)}</p>
                <table>
                  <thead><tr><th scope="col"><span className="sr-only">Hitungan</span></th><th scope="col" className="num">{nowLabel}</th><th scope="col" className="num">{beforeLabel}</th><th scope="col" className="num">Beda</th></tr></thead>
                  <tbody>
                    {METRICS.map(([key, label]) => (
                      <tr key={key}><th scope="row">{label}</th><td className="num"><b>{nf(now[key])}</b></td><td className="num">{data === "belum" ? "-" : nf(before[key])}</td><td className="num"><Delta now={now[key]} before={before[key]} known={known} /></td></tr>
                    ))}
                    <tr><th scope="row">Klik WA per pengunjung</th><td className="num"><b>{pct(waRate(now))}</b></td><td className="num">{data === "belum" ? "-" : pct(waRate(before))}</td><td className="num"><Delta now={waRate(now) ?? 0} before={waRate(before) ?? 0} known={known && now.v > 0 && before.v > 0} /></td></tr>
                  </tbody>
                </table>
                {!known && <p className="sc-note">{data === "belum" ? `Belum ada pembanding: hitungan baru dimulai ${rangeText(first, first)}.` : `Belum bisa dibandingkan dengan adil: hitungan baru dimulai ${rangeText(first, first)}.`}</p>}
                {past.length > 1 && (
                  <details>
                    <summary>Riwayat {past.length} periode</summary>
                    <table>
                      <thead><tr><th scope="col">Periode</th><th scope="col" className="num">Pengunjung</th><th scope="col" className="num">Klik WA</th></tr></thead>
                      <tbody>{past.map((p) => <tr key={p.from}><th scope="row">{p.label}</th><td className="num">{nf(p.v)}</td><td className="num">{nf(p.wa)}</td></tr>)}</tbody>
                    </table>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      )}
      <p className="small muted">Periode yang masih berjalan dibandingkan sampai hari yang sama, misalnya Senin–Rabu dengan Senin–Rabu minggu lalu.</p>
    </section>
  );
}
