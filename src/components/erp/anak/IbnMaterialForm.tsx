"use client";

// Form Bahan Baku IBN: beli (masuk stok IB / langsung ke tamu) atau keluar (surat jalan / dipakai produksi IB).
import { useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { Select } from "@/components/ui";
import { saveIbnMaterial } from "@/app/anak-usaha/(panel)/bahan-baku/actions";
import { IBN_KIND_LABEL, IBN_MATERIALS, IBN_PRODUCTS, IBN_UNITS, type IbnKind } from "@/lib/ops/ibnMaterials";

type Opt = { value: string; label: string; group?: string };
export type IbnMaterialValue = {
  id?: string; kind: IbnKind; moveDate: string; material: string; quantity: number | null; unit: string; price: number | null; total: number | null;
  supplier: string; forProduct: string; customerName: string; sjNumber: string; payAccount: string; dueDate: string; category: string; note: string;
};

const n = (s: string) => { const v = Number(s.replace(/\./g, "").replace(",", ".")); return s.trim() && Number.isFinite(v) ? v : null; };

export function IbnMaterialForm({ value, categories, stock, sjNumbers }: { value: IbnMaterialValue; categories: Opt[]; stock: { material: string; unit: string; qty: number }[]; sjNumbers: string[] }) {
  const [kind, setKind] = useState<IbnKind>(value.kind);
  const [pay, setPay] = useState(value.payAccount || "kas_ibn");
  const [qty, setQty] = useState(value.quantity?.toString() ?? "");
  const [price, setPrice] = useState(value.price?.toString() ?? "");
  const [total, setTotal] = useState(value.total?.toString() ?? "");
  const [manual, setManual] = useState(Boolean(value.id && value.total));
  const buy = kind === "stok" || kind === "langsung";
  const auto = n(qty) != null && n(price) != null ? Math.round(n(qty)! * n(price)!) : null;
  const shown = manual ? total : auto != null ? String(auto) : "";
  return (
    <ActionForm action={saveIbnMaterial} className="form-section">
      {value.id && <input type="hidden" name="id" value={value.id} />}
      <div className="field full">
        <label>Jenis catatan</label>
        <div className="seg">
          {(Object.keys(IBN_KIND_LABEL) as IbnKind[]).map((k) => (
            <label key={k} className={`seg-btn${kind === k ? " is-on" : ""}`}><input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} /> {IBN_KIND_LABEL[k]}</label>
          ))}
        </div>
      </div>
      <div className="form-grid">
        <div className="field"><label htmlFor="ib-date">Tanggal</label><input id="ib-date" type="date" name="moveDate" defaultValue={value.moveDate} required /></div>
        <div className="field"><label htmlFor="ib-prod">Untuk produk</label><Select id="ib-prod" name="forProduct" defaultValue={value.forProduct || ""} options={[{ value: "", label: "Pilih…" }, ...IBN_PRODUCTS.map((p) => ({ value: p, label: p }))]} /></div>
        <div className="field"><label htmlFor="ib-mat">Bahan baku</label><input id="ib-mat" name="material" list="ib-mats" defaultValue={value.material} required placeholder="mis. Pasir Cimalaka" /></div>
        <div className="field"><label htmlFor="ib-qty">Jumlah &amp; satuan</label>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}><input id="ib-qty" name="quantity" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} required style={{ maxWidth: 120 }} />
            <select name="unit" defaultValue={value.unit || "m³"} aria-label="Satuan">{IBN_UNITS.map((u) => <option key={u}>{u}</option>)}</select></div>
        </div>
        {buy ? (
          <>
            <div className="field"><label htmlFor="ib-sup">Pemasok</label><input id="ib-sup" name="supplier" defaultValue={value.supplier} required /></div>
            {kind === "langsung" && <div className="field"><label htmlFor="ib-cust">Tamu penerima</label><input id="ib-cust" name="customerName" defaultValue={value.customerName} required /></div>}
            <div className="field"><label htmlFor="ib-price">Harga satuan (Rp)</label><input id="ib-price" name="price" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
            <div className="field"><label htmlFor="ib-total">Total (Rp) {!manual && <span className="help">otomatis</span>}</label><input id="ib-total" name="total" inputMode="numeric" value={shown} onChange={(e) => { setManual(true); setTotal(e.target.value); }} /></div>
            <div className="field"><label htmlFor="ib-pay">Pembayaran</label><Select id="ib-pay" name="payAccount" value={pay} onChange={setPay} options={[{ value: "kas_ibn", label: "Kas IBN (Buku Kas IBN)" }, { value: "tf_lina", label: "TF Lina (transfer)" }, { value: "cash_lina", label: "Cash Lina (tunai)" }, { value: "tempo", label: "Tempo → hutang U-Ditch" }]} /></div>
            {pay === "tempo" && <div className="field"><label htmlFor="ib-due">Jatuh tempo (opsional)</label><input id="ib-due" type="date" name="dueDate" defaultValue={value.dueDate} /></div>}
            <div className="field"><label htmlFor="ib-cat">Kategori biaya</label><Select id="ib-cat" name="category" defaultValue={value.category} searchable menuWidth={360} options={[{ value: "", label: "Otomatis dari nama bahan" }, ...categories]} /></div>
          </>
        ) : (
          <>
            {kind === "sj" && <>
              <div className="field"><label htmlFor="ib-sj">No. surat jalan</label><input id="ib-sj" name="sjNumber" list="ib-sjs" defaultValue={value.sjNumber} required placeholder="mis. SJ-IBN-M000021" /></div>
              <div className="field"><label htmlFor="ib-cust2">Tujuan / tamu</label><input id="ib-cust2" name="customerName" defaultValue={value.customerName} /></div>
            </>}
            <div className="field full small muted">Stok IBN di IB: {stock.length ? stock.map((s) => `${s.material} ${s.qty.toLocaleString("id-ID")} ${s.unit}`).join(" · ") : "belum ada"}</div>
          </>
        )}
        <div className="field full"><label htmlFor="ib-note">Catatan</label><input id="ib-note" name="note" defaultValue={value.note} /></div>
      </div>
      <datalist id="ib-mats">{[...new Set([...stock.map((s) => s.material), ...IBN_MATERIALS])].map((m) => <option key={m} value={m} />)}</datalist>
      <datalist id="ib-sjs">{sjNumbers.map((s) => <option key={s} value={s} />)}</datalist>
      <div className="form-actions"><SubmitButton>{value.id ? "Simpan perubahan" : "Simpan"}</SubmitButton></div>
    </ActionForm>
  );
}
