// Bahan Baku IBN (Anak Perusahaan · U-Ditch): pembelian bahan baku oleh Lina (CV. Istana Bangun Nusantara) dan arusnya.
// Stok IBN di IB = beli "masuk stok IB" − keluar (surat jalan / dipakai produksi). "Langsung ke tamu" tidak mengubah stok.
import Link from "next/link";
import { sql } from "drizzle-orm";
import { ActionButton } from "@/components/erp/ActionButton";
import { IbnMaterialForm } from "@/components/erp/anak/IbnMaterialForm";
import { Kpis } from "@/components/erp/ui";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { getDb } from "@/db";
import { requireAnak } from "@/lib/auth";
import { isDate, tgl, today } from "@/lib/erp/util";
import { IBN_KIND_LABEL, IBN_PRODUCTS, materialKey, type IbnKind } from "@/lib/ops/ibnMaterials";
import { categoriesFor, categoryLabel, UDITCH_GROUPS } from "@/lib/ops/uditch";
import { can } from "@/lib/roles";
import { deleteIbnMaterial } from "./actions";

export const metadata = { title: "Bahan Baku IBN" };
export const dynamic = "force-dynamic";

const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;
const qty = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 2 });
const PAY: Record<string, string> = { kas_ibn: "Kas IBN", tf_lina: "TF Lina", cash_lina: "Cash Lina", tempo: "Tempo (hutang)" };
const OK: Record<string, string> = { stok: "Pembelian tersimpan: masuk stok IB (tercatat juga di Barang masuk IB).", langsung: "Pembelian tersimpan: langsung ke tamu, stok tidak berubah.", sj: "Bahan keluar lewat surat jalan tercatat.", pakai: "Pemakaian produksi tercatat." };

type Row = { id: string; move_date: string; direction: string; kind: IbnKind; material: string; quantity: number; unit: string; price: number; total: number; supplier: string | null; for_product: string | null; customer_name: string | null; sj_number: string | null; pay_account: string | null; category: string | null; note: string; created_by_name: string | null };

export default async function BahanBakuIbn({ searchParams }: { searchParams: Promise<{ baru?: string; ubah?: string; ok?: string; from?: string; to?: string; produk?: string }> }) {
  const user = await requireAnak("uditch", "keuangan");
  const canEdit = can(user.roles, "keuangan") || can(user.roles, "uditch");
  const sp = await searchParams;
  const t = today();
  const from = isDate(sp.from) ? sp.from : `${t.slice(0, 7)}-01`;
  const to = isDate(sp.to) ? sp.to : t;
  const produk = (IBN_PRODUCTS as readonly string[]).includes(sp.produk ?? "") ? sp.produk! : "";
  const db = await getDb();
  const [all, sjs, debts] = await Promise.all([
    db.all<Row>(sql`select * from ops_ibn_materials order by move_date desc, created_at desc`),
    db.all<{ number: string }>(sql`select number from ops_delivery_notes where issuer = 'ibn' order by note_date desc limit 60`),
    db.all<{ source_key: string; paid: number; amount: number; due_date: string | null }>(sql`select d.source_key, d.amount, d.due_date, coalesce((select sum(amount) from ops_uditch_debt_payments p where p.debt_id = d.id), 0) paid from ops_uditch_debts d where d.source_key like 'bahan:%'`),
  ]);
  const debtBy = new Map(debts.map((d) => [d.source_key.slice(6), d]));
  // Stok per bahan + satuan (semua tanggal).
  const stockMap = new Map<string, { material: string; unit: string; qty: number; masuk: number; keluar: number }>();
  for (const r of all) {
    const k = materialKey(r.material, r.unit);
    const s = stockMap.get(k) ?? { material: r.material, unit: r.unit, qty: 0, masuk: 0, keluar: 0 };
    if (r.kind === "stok") { s.qty += r.quantity; s.masuk += r.quantity; }
    else if (r.direction === "keluar") { s.qty -= r.quantity; s.keluar += r.quantity; }
    stockMap.set(k, s);
  }
  const stock = [...stockMap.values()].filter((s) => s.masuk > 0).sort((a, b) => a.material.localeCompare(b.material));
  const rows = all.filter((r) => r.move_date >= from && r.move_date <= to && (!produk || r.for_product === produk));
  const buys = rows.filter((r) => r.direction === "masuk");
  const spent = buys.reduce((s, r) => s + r.total, 0);
  const byProduct = IBN_PRODUCTS.map((p) => ({ p, total: buys.filter((r) => r.for_product === p).reduce((s, r) => s + r.total, 0) })).filter((x) => x.total > 0);
  const editing = sp.ubah ? all.find((r) => r.id === sp.ubah) : undefined;
  const catOpts = categoriesFor("keluar").map((c) => ({ value: c.code, label: `${c.code} · ${c.label}`, group: UDITCH_GROUPS[c.group as keyof typeof UDITCH_GROUPS] }));
  const debtOf = (id: string) => debtBy.get(id);
  const qs = (extra: Record<string, string>) => `/anak-usaha/bahan-baku?${new URLSearchParams({ from, to, ...(produk ? { produk } : {}), ...extra })}`;
  return (
    <ZahirPage
      title="Bahan Baku IBN"
      sub="Bahan baku dibeli Lina (CV. Istana Bangun Nusantara): masuk stok IB atau langsung ke tamu (IBN sebagai ekspedisi). Keluar dari IB lewat surat jalan atau dipakai produksi."
      hub="/anak-usaha/menu/ibn"
      actions={canEdit ? <>
        <Link href={qs({ baru: "beli" })} className="btn btn-blue btn-sm">Catat pembelian</Link>
        <Link href={qs({ baru: "keluar" })} className="btn btn-ghost btn-sm">Catat bahan keluar</Link>
        <Link href="/anak-usaha/invoice-ibn/baru" className="btn btn-ghost btn-sm">Invoice IBN baru</Link>
      </> : undefined}
    >
      {sp.ok && OK[sp.ok] && <p className="alert alert-ok">{OK[sp.ok]}</p>}
      {canEdit && (sp.baru || editing) && (
        <IbnMaterialForm
          key={editing?.id ?? sp.baru}
          categories={catOpts}
          stock={stock.map((s) => ({ material: s.material, unit: s.unit, qty: s.qty }))}
          sjNumbers={sjs.map((s) => s.number)}
          value={editing ? {
            id: editing.id, kind: editing.kind, moveDate: editing.move_date, material: editing.material, quantity: editing.quantity, unit: editing.unit, price: editing.price || null, total: editing.total || null,
            supplier: editing.supplier ?? "", forProduct: editing.for_product ?? "", customerName: editing.customer_name ?? "", sjNumber: editing.sj_number ?? "", payAccount: editing.pay_account ?? "", dueDate: debtOf(editing.id)?.due_date ?? "", category: editing.category ?? "", note: editing.note,
          } : { kind: sp.baru === "keluar" ? "sj" : "stok", moveDate: t, material: "", quantity: null, unit: "m³", price: null, total: null, supplier: "", forProduct: "", customerName: "", sjNumber: "", payAccount: "kas_ibn", dueDate: "", category: "", note: "" }}
        />
      )}

      <h2 className="form-sub">Stok bahan baku IBN di IB</h2>
      <div className="admin-table">
        <table>
          <thead><tr><th>Bahan</th><th className="num">Masuk</th><th className="num">Keluar</th><th className="num">Stok</th><th>Satuan</th></tr></thead>
          <tbody>
            {stock.length ? stock.map((s) => <tr key={`${s.material}|${s.unit}`}><td><b>{s.material}</b></td><td className="num">{qty(s.masuk)}</td><td className="num">{qty(s.keluar)}</td><td className="num"><b>{qty(s.qty)}</b></td><td>{s.unit}</td></tr>)
              : <tr><td colSpan={5} className="muted">Belum ada bahan IBN yang masuk stok IB.</td></tr>}
          </tbody>
        </table>
      </div>

      <form method="get" className="filter-bar" style={{ marginTop: 14 }}>
        <div className="field"><label htmlFor="bb-f">Dari</label><input id="bb-f" type="date" name="from" defaultValue={from} /></div>
        <div className="field"><label htmlFor="bb-t">Sampai</label><input id="bb-t" type="date" name="to" defaultValue={to} /></div>
        <div className="field"><label htmlFor="bb-p">Untuk produk</label><select id="bb-p" name="produk" defaultValue={produk}><option value="">Semua</option>{IBN_PRODUCTS.map((p) => <option key={p}>{p}</option>)}</select></div>
        <button type="submit" className="btn btn-ghost btn-sm">Tampilkan</button>
      </form>
      <Kpis items={[
        { label: "Pembelian periode ini", value: rp(spent), sub: `${buys.length} pembelian` },
        ...byProduct.map((x) => ({ label: `Untuk ${x.p}`, value: rp(x.total) })),
      ]} />
      <div className="admin-table">
        <table>
          <thead><tr><th>Tanggal</th><th>Jenis</th><th>Bahan</th><th className="num">Jumlah</th><th>Untuk</th><th>Pemasok / tujuan</th><th>Bayar</th><th className="num">Total</th><th /></tr></thead>
          <tbody>
            {rows.length ? rows.map((r) => {
              const debt = debtOf(r.id);
              return (
                <tr key={r.id}>
                  <td>{tgl(r.move_date)}</td>
                  <td className="small">{IBN_KIND_LABEL[r.kind]}</td>
                  <td><b>{r.material}</b>{r.note && <div className="small muted">{r.note}</div>}</td>
                  <td className="num">{r.direction === "keluar" ? "−" : ""}{qty(r.quantity)} {r.unit}</td>
                  <td>{r.for_product ?? "-"}</td>
                  <td>{r.direction === "masuk" ? <>{r.supplier}{r.kind === "langsung" && r.customer_name && <div className="small">→ {r.customer_name}</div>}</> : <>{r.sj_number ? `SJ ${r.sj_number}` : "Dipakai produksi"}{r.customer_name && <div className="small">→ {r.customer_name}</div>}</>}</td>
                  <td className="small">{r.direction === "masuk" ? <>{PAY[r.pay_account ?? ""] ?? "-"}{debt && <div>{debt.paid >= debt.amount - 0.5 ? "lunas" : `sisa ${rp(debt.amount - debt.paid)}`}</div>}<div className="muted">{categoryLabel(r.category)}</div></> : "-"}</td>
                  <td className="num">{r.direction === "masuk" ? rp(r.total) : "-"}</td>
                  <td className="small">{canEdit && <><Link href={qs({ ubah: r.id })}>Ubah</Link> · <ActionButton action={deleteIbnMaterial.bind(null, r.id)} label="Hapus" confirmText={`Hapus catatan ${r.material} ${qty(r.quantity)} ${r.unit} (${tgl(r.move_date)})? Barang masuk IB, baris kas Lina, dan hutangnya ikut dihapus.`} className="link-btn" /></>}</td>
                </tr>
              );
            }) : <tr><td colSpan={9} className="muted">Tidak ada catatan pada periode ini.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="small muted">Dibayar TF / Cash Lina → otomatis uang keluar di <Link href="/anak-usaha/uditch">Operational U-Ditch</Link>. Tempo → masuk <Link href="/anak-usaha/hutang-piutang?tab=hutang">Hutang U-Ditch</Link>. Bahan yang diantar langsung ke tamu bisa ditagih lewat <Link href="/anak-usaha/invoice-ibn">Invoice IBN</Link>.</p>
    </ZahirPage>
  );
}
