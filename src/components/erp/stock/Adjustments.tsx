// Penyesuaian stok: satu data untuk Operasional (/operasional/stok/penyesuaian) dan Keuangan (/akuntansi/penyesuaian-stok).
// Dicatat, diubah, atau dihapus dari salah satu = langsung sama di yang lain, termasuk stok barang dan jurnalnya.
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { deleteAdjustment } from "@/app/operasional/actions/stock";
import { ConfirmAction } from "@/components/erp/ConfirmAction";
import { JournalView } from "@/components/erp/JournalView";
import { BackLink, Ok, PageHead, Rp } from "@/components/erp/ui";
import { AdjustmentForm } from "@/components/ops/AdjustmentForm";
import { getDb, schema } from "@/db";
import { requireModule, requirePerm } from "@/lib/auth";
import { ADJUST_BASE, type AdjustArea } from "@/lib/erp/adjustPath";
import { journalFor, stockLevels, unitCost } from "@/lib/erp/server";
import { formatQty, tgl, today } from "@/lib/erp/util";
import { can, canWrite } from "@/lib/roles";

type DB = Awaited<ReturnType<typeof getDb>>;

async function access(area: AdjustArea) {
  const user = area === "keuangan" ? await requireModule("keuangan") : await requirePerm("lihat_ops");
  return {
    canEdit: canWrite(user.roles, "stok") || canWrite(user.roles, "keuangan"),
    /** Nilai rupiah & jurnal: semua yang boleh membuka Keuangan; di Operasional hanya staf keuangan. */
    showValue: area === "keuangan" || can(user.roles, "keuangan"),
    canCount: can(user.roles, "opname"),
  };
}

async function itemOptions(db: DB, showValue: boolean, keep?: string) {
  const [items, levels] = await Promise.all([
    db.select().from(schema.items).where(eq(schema.items.trackStock, true)).orderBy(asc(schema.items.code)),
    stockLevels(db),
  ]);
  return items
    .filter((i) => (i.active || i.id === keep) && (i.kind === "barang_jadi" || i.kind === "bahan_baku"))
    .map((i) => ({ id: i.id, code: i.code, name: i.name, unit: i.unit, onHand: levels.get(i.id)?.qty ?? 0, avgCost: showValue ? unitCost(levels.get(i.id), i) : 0 }));
}

const LINKED: Record<AdjustArea, string> = {
  operasional: "Saldo awal, hasil stok opname, barang rusak atau hilang. Datanya sama dengan Penyesuaian stok di Keuangan.",
  keuangan: "Saldo awal, hasil stok opname, barang rusak atau hilang. Datanya sama dengan Penyesuaian stok di Operasional.",
};

export async function AdjustmentList({ area, ok }: { area: AdjustArea; ok?: string }) {
  const { canEdit, showValue } = await access(area);
  const base = ADJUST_BASE[area];
  const db = await getDb();
  const rows = await db
    .select({ a: schema.adjustments, name: schema.items.name, unit: schema.items.unit, by: schema.users.name })
    .from(schema.adjustments)
    .leftJoin(schema.items, eq(schema.items.id, schema.adjustments.itemId))
    .leftJoin(schema.users, eq(schema.users.id, schema.adjustments.createdBy))
    .orderBy(desc(schema.adjustments.date), desc(schema.adjustments.number))
    .limit(300);
  return (
    <>
      <PageHead title="Penyesuaian stok" sub={LINKED[area]}>
        {canEdit && <Link href={`${base}/baru`} className="btn btn-primary btn-sm">+ Penyesuaian</Link>}
      </PageHead>
      <Ok ok={ok} />
      <div className="admin-table">
        <table>
          <thead><tr><th>Nomor</th><th>Tanggal</th><th>Barang</th><th>Alasan</th><th>Dicatat oleh</th><th className="num">Qty</th>{showValue && <th className="num">Nilai</th>}</tr></thead>
          <tbody>
            {rows.map(({ a, name, unit, by }) => (
              <tr key={a.id}>
                <td><Link href={`${base}/${a.id}`}><b>{a.number}</b></Link></td>
                <td>{tgl(a.date)}</td>
                <td>{name}</td>
                <td className="small">{a.reason}</td>
                <td className="small">{by ?? "-"}</td>
                <td className={`num${a.qty < 0 ? " text-bahaya" : ""}`}>{a.qty > 0 ? "+" : ""}{formatQty(a.qty)} {unit}</td>
                {showValue && <td className="num"><Rp n={Math.round(a.qty * a.unitCost)} /></td>}
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="muted" style={{ padding: 24 }}>Belum ada penyesuaian. Mulai dengan mencatat saldo awal stok tiap barang.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

export async function AdjustmentNew({ area, itemId, opening }: { area: AdjustArea; itemId?: string; opening?: boolean }) {
  const { canEdit, showValue } = await access(area);
  const base = ADJUST_BASE[area];
  if (!canEdit) redirect(base);
  const items = await itemOptions(await getDb(), showValue);
  return (
    <>
      <BackLink href={base}>Penyesuaian stok</BackLink>
      <PageHead title="Penyesuaian stok" />
      <AdjustmentForm area={area} date={today()} itemId={itemId} opening={opening} items={items} showCost={showValue} />
    </>
  );
}

export async function AdjustmentDetail({ area, id, ok }: { area: AdjustArea; id: string; ok?: string }) {
  const { canEdit, showValue, canCount } = await access(area);
  const base = ADJUST_BASE[area];
  const db = await getDb();
  const a = await db.query.adjustments.findFirst({ where: eq(schema.adjustments.id, id) });
  if (!a) notFound();
  const [item, move, journal] = await Promise.all([
    db.query.items.findFirst({ where: eq(schema.items.id, a.itemId) }),
    db.query.stockMoves.findFirst({ where: and(eq(schema.stockMoves.sourceId, id), eq(schema.stockMoves.itemId, a.itemId)) }),
    showValue ? journalFor(db, "penyesuaian", id) : [],
  ]);
  const opening = move?.source === "saldo_awal";
  // Selisih sebuah stok opname: dikelola dari dokumen opname, bukan dari halaman ini.
  const count = a.countId ? await db.query.stockCounts.findFirst({ where: eq(schema.stockCounts.id, a.countId) }) : undefined;
  const canEditHere = canEdit && !a.countId;
  const items = canEditHere ? await itemOptions(db, showValue, a.itemId) : [];
  return (
    <>
      <BackLink href={base}>Penyesuaian stok</BackLink>
      <PageHead title={a.number} sub={`${tgl(a.date)} · ${item?.name ?? ""} ${a.qty > 0 ? "+" : ""}${formatQty(a.qty)} ${item?.unit ?? ""}${opening ? " · saldo awal" : ""}`} />
      <Ok ok={ok} />
      <div className="stack" style={{ gap: 20 }}>
        {a.countId && (
          <section className="admin-card">
            <p>Selisih stok opname{count ? <> {canCount ? <Link href={`/operasional/stok/opname/${count.id}`}><b>{count.number}</b></Link> : <b>{count.number}</b>}</> : ""}. Ubah atau hapus lewat dokumen stok opname di Operasional.</p>
          </section>
        )}
        {canEditHere ? (
          <AdjustmentForm area={area} id={a.id} date={a.date} itemId={a.itemId} qty={a.qty} unitCost={showValue && a.qty > 0 ? a.unitCost : undefined} reason={a.reason} opening={opening} items={items} showCost={showValue} />
        ) : (
          !a.countId && <section className="admin-card"><p>{a.reason}</p></section>
        )}
        {showValue && <JournalView lines={journal} />}
        {canEditHere && <div><ConfirmAction action={deleteAdjustment.bind(null, a.id, area)} label="Hapus penyesuaian" confirmText={`Hapus ${a.number}? Stok dan jurnalnya ikut dihapus.`} /></div>}
      </div>
    </>
  );
}
