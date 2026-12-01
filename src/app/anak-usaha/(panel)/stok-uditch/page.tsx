// Bahan Baku & Stok U-Ditch (permintaan pemilik 01/12/2026): stok bahan baku U-Ditch (catat beli / pakai / koreksi) dan
// stok produk U-Ditch & tutup dari Stok pabrik — langsung terlihat di satu halaman bagian Proyek U-Ditch.
import Link from "next/link";
import { sql } from "drizzle-orm";
import { ActionButton } from "@/components/erp/ActionButton";
import { UditchMaterialForm } from "@/components/erp/anak/UditchMaterialForm";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { Kpis } from "@/components/erp/ui";
import { getDb } from "@/db";
import { requireAnak } from "@/lib/auth";
import { isDate, today } from "@/lib/erp/util";
import { categoriesFor, categoryLabel, UDITCH_GROUPS } from "@/lib/ops/uditch";
import { UD_KIND_LABEL, udMaterialKey, udStockDelta, type UdKind } from "@/lib/ops/uditchMaterials";
import { can } from "@/lib/roles";
import { deleteUditchMaterial } from "./actions";

export const metadata = { title: "Bahan Baku & Stok U-Ditch" };
export const dynamic = "force-dynamic";

type Row = { id: string; move_date: string; kind: UdKind; material: string; quantity: number; unit: string; price: number; total: number; supplier: string | null; for_product: string | null; pay_account: string | null; category: string | null; note: string; created_by_name: string | null };
const PAY: Record<string, string> = { tf_lina: "TF Lina", cash_lina: "Cash Lina", tempo: "Tempo (hutang)" };
const rp = (v: number) => `Rp${Math.round(v).toLocaleString("id-ID")}`;
const fmt = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 2 });
const tgl = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export default async function StokUditch({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; baru?: string; ubah?: string; ok?: string }> }) {
  const user = await requireAnak("uditch", "keuangan");
  const canEdit = can(user.roles, "keuangan") || can(user.roles, "uditch");
  const sp = await searchParams;
  const t = today();
  const from = isDate(sp.from) ? sp.from : `${t.slice(0, 7)}-01`;
  const to = isDate(sp.to) ? sp.to : t;
  const db = await getDb();
  const [all, products, debts] = await Promise.all([
    db.all<Row>(sql`select * from ops_uditch_materials order by move_date desc, created_at desc`),
    // Stok produk U-Ditch & tutup di Stok pabrik (barang jadi aktif), sama dengan halaman Stok.
    db.all<{ name: string; unit: string; stok: number }>(sql`select i.name, i.unit, coalesce((select sum(m.qty) from inv_stock_moves m where m.item_id = i.id), 0) stok from fin_items i where i.active = 1 and (lower(i.name) like '%u-ditch%' or lower(i.name) like '%uditch%') order by lower(i.name) like 'tutup%', i.name`),
    db.all<{ source_key: string; paid: number; amount: number }>(sql`select d.source_key, d.amount, coalesce((select sum(amount) from ops_uditch_debt_payments p where p.debt_id = d.id), 0) paid from ops_uditch_debts d where d.source_key like 'bahanud:%'`),
  ]);
  const debtBy = new Map(debts.map((d) => [d.source_key.slice(8), d]));
  const stockMap = new Map<string, { material: string; unit: string; qty: number; beli: number; pakai: number; koreksi: number; nilai: number; lastPrice: number }>();
  for (const r of [...all].reverse()) {
    const k = udMaterialKey(r.material, r.unit);
    const s = stockMap.get(k) ?? { material: r.material, unit: r.unit, qty: 0, beli: 0, pakai: 0, koreksi: 0, nilai: 0, lastPrice: 0 };
    const q = Number(r.quantity);
    s.qty += udStockDelta(r.kind, q);
    if (r.kind === "beli") { s.beli += q; s.nilai += Number(r.total); if (r.price) s.lastPrice = Number(r.price); }
    else if (r.kind === "pakai") s.pakai += q;
    else s.koreksi += q;
    stockMap.set(k, s);
  }
  const stock = [...stockMap.values()].sort((a, b) => a.material.localeCompare(b.material));
  const rows = all.filter((r) => r.move_date >= from && r.move_date <= to);
  const spent = rows.filter((r) => r.kind === "beli").reduce((s, r) => s + Number(r.total), 0);
  const editing = sp.ubah ? all.find((r) => r.id === sp.ubah) : undefined;
  const catOpts = categoriesFor("keluar").map((c) => ({ value: c.code, label: `${c.code} · ${c.label}`, group: UDITCH_GROUPS[c.group as keyof typeof UDITCH_GROUPS] }));
  const qs = (extra: Record<string, string>) => `/anak-usaha/stok-uditch?${new URLSearchParams({ from, to, ...extra })}`;
  const uditch = products.filter((p) => !p.name.toLowerCase().startsWith("tutup"));
  const tutup = products.filter((p) => p.name.toLowerCase().startsWith("tutup"));
  const sum = (xs: { stok: number }[]) => xs.reduce((s, p) => s + Math.max(0, Number(p.stok)), 0);

  return (
    <ZahirPage title="Bahan Baku & Stok U-Ditch" sub="Stok bahan baku U-Ditch (dicatat Lina: beli, pakai produksi, koreksi hitung fisik) dan stok produk U-Ditch & tutup dari Stok pabrik." hub="/anak-usaha/menu/uditch"
      actions={canEdit ? <>
        <Link href={qs({ baru: "beli" })} className="btn btn-blue btn-sm">Catat pembelian</Link>
        <Link href={qs({ baru: "pakai" })} className="btn btn-ghost btn-sm">Catat pemakaian</Link>
        <Link href={qs({ baru: "koreksi" })} className="btn btn-ghost btn-sm">Koreksi hitung fisik</Link>
      </> : undefined}>
      {sp.ok && <p className="alert alert-ok">Tersimpan.</p>}
      {canEdit && (sp.baru || editing) && (
        <section className="zd-card" style={{ marginBottom: 16 }}>
          <h2>{editing ? "Ubah catatan" : UD_KIND_LABEL[(sp.baru as UdKind) in UD_KIND_LABEL ? (sp.baru as UdKind) : "beli"]}</h2>
          <UditchMaterialForm
            key={editing?.id ?? sp.baru}
            categories={catOpts}
            stock={stock.map((s) => ({ material: s.material, unit: s.unit, qty: s.qty }))}
            value={editing ? {
              id: editing.id, kind: editing.kind, moveDate: editing.move_date, material: editing.material, quantity: Number(editing.quantity), unit: editing.unit, price: Number(editing.price) || null, total: Number(editing.total) || null,
              supplier: editing.supplier ?? "", forProduct: editing.for_product ?? "", payAccount: editing.pay_account ?? "", dueDate: "", category: editing.category ?? "", note: editing.note,
            } : { kind: (["beli", "pakai", "koreksi"].includes(sp.baru ?? "") ? sp.baru : "beli") as UdKind, moveDate: t, material: "", quantity: null, unit: "sak", price: null, total: null, supplier: "", forProduct: "U-Ditch", payAccount: "cash_lina", dueDate: "", category: "", note: "" }}
          />
          <p className="small"><Link href={qs({})}>Tutup form</Link></p>
        </section>
      )}

      <Kpis items={[
        { label: "Jenis bahan baku", value: String(stock.length) },
        { label: "Pembelian periode ini", value: rp(spent) },
        { label: "Stok U-Ditch (pcs)", value: fmt(sum(uditch)) },
        { label: "Stok tutup U-Ditch (pcs)", value: fmt(sum(tutup)) },
      ]} />

      <section className="admin-table" style={{ marginTop: 16 }}>
        <h2 className="zf-h3">Stok bahan baku U-Ditch</h2>
        <table>
          <thead><tr><th>Bahan</th><th className="num">Beli</th><th className="num">Pakai</th><th className="num">Koreksi</th><th className="num">Sisa stok</th><th className="num">Harga terakhir</th><th className="num">Total dibeli</th></tr></thead>
          <tbody>
            {stock.map((s) => (
              <tr key={udMaterialKey(s.material, s.unit)}>
                <td><b>{s.material}</b> <span className="muted small">({s.unit})</span></td>
                <td className="num">{fmt(s.beli)}</td><td className="num">{fmt(s.pakai)}</td><td className="num">{s.koreksi ? fmt(s.koreksi) : "-"}</td>
                <td className="num"><b style={s.qty <= 0 ? { color: "#b42318" } : undefined}>{fmt(s.qty)} {s.unit}</b></td>
                <td className="num">{s.lastPrice ? rp(s.lastPrice) : "-"}</td><td className="num">{rp(s.nilai)}</td>
              </tr>
            ))}
            {!stock.length && <tr><td colSpan={7}>Belum ada catatan bahan baku U-Ditch. Mulai dengan <b>Catat pembelian</b> atau <b>Koreksi hitung fisik</b> untuk stok awal.</td></tr>}
          </tbody>
        </table>
      </section>

      <section className="admin-table" style={{ marginTop: 16 }}>
        <h2 className="zf-h3">Stok produk U-Ditch & tutup (dari Stok pabrik)</h2>
        <table>
          <thead><tr><th>Produk</th><th className="num">Stok</th></tr></thead>
          <tbody>
            {products.map((p) => <tr key={p.name}><td>{p.name}</td><td className="num"><b style={Number(p.stok) < 0 ? { color: "#b42318" } : undefined}>{fmt(Number(p.stok))} {p.unit}</b></td></tr>)}
          </tbody>
        </table>
        <p className="small muted">Angka minus = sudah dikirim melebihi stok tercatat (produksi / opname belum diinput di Stok pabrik).</p>
      </section>

      <section className="admin-table" style={{ marginTop: 16 }}>
        <form method="get" className="filter-bar">
          <div className="field"><label htmlFor="s-f">Dari</label><input id="s-f" type="date" name="from" defaultValue={from} /></div>
          <div className="field"><label htmlFor="s-t">Sampai</label><input id="s-t" type="date" name="to" defaultValue={to} /></div>
          <button className="btn btn-blue btn-sm">Tampilkan</button>
        </form>
        <h2 className="zf-h3">Riwayat catatan ({rows.length})</h2>
        <table>
          <thead><tr><th>Tanggal</th><th>Jenis</th><th>Bahan</th><th className="num">Jumlah</th><th>Pemasok / untuk</th><th className="num">Total</th><th>Bayar</th>{canEdit && <th />}</tr></thead>
          <tbody>
            {rows.map((r) => {
              const debt = debtBy.get(r.id);
              return (
                <tr key={r.id}>
                  <td className="nowrap">{tgl(r.move_date)}</td>
                  <td className="small">{UD_KIND_LABEL[r.kind]}</td>
                  <td>{r.material}{r.note && <div className="small muted">{r.note}</div>}</td>
                  <td className="num">{fmt(udStockDelta(r.kind, Number(r.quantity)))} {r.unit}</td>
                  <td className="small">{[r.supplier, r.for_product].filter(Boolean).join(" · ")}</td>
                  <td className="num">{r.kind === "beli" ? rp(Number(r.total)) : "-"}</td>
                  <td className="small">{r.kind === "beli" ? <>{PAY[r.pay_account ?? ""] ?? "-"}{debt && <div>{debt.paid >= debt.amount - 0.5 ? "lunas" : `sisa ${rp(debt.amount - debt.paid)}`}</div>}<div className="muted">{categoryLabel(r.category)}</div></> : "-"}</td>
                  {canEdit && <td className="nowrap small"><Link href={qs({ ubah: r.id })}>Ubah</Link> <ActionButton action={deleteUditchMaterial.bind(null, r.id)} label="Hapus" confirmText={`Hapus catatan ${r.material}?`} className="link-btn" /></td>}
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={8}>Tidak ada catatan pada periode ini.</td></tr>}
          </tbody>
        </table>
      </section>
    </ZahirPage>
  );
}
