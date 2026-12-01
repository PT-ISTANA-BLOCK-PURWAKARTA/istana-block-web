"use client";

// Form Bahan Baku U-Ditch: beli (masuk stok, bayar TF/Cash Lina atau tempo), pakai produksi, koreksi hitung fisik.
import { useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { Select } from "@/components/ui";
import { saveUditchMaterial } from "@/app/anak-usaha/(panel)/stok-uditch/actions";
import { UD_KIND_LABEL, UD_MATERIALS, UD_PRODUCTS, UD_UNITS, type UdKind } from "@/lib/ops/uditchMaterials";

type Opt = { value: string; label: string; group?: string };
export type UditchMaterialValue = {
  id?: string; kind: UdKind; moveDate: string; material: string; quantity: number | null; unit: string; price: number | null; total: number | null;
  supplier: string; forProduct: string; payAccount: string; dueDate: string; category: string; note: string;
};
const n = (s: string) => { const v = Number(s.replace(/\./g, "").replace(",", ".")); return s.trim() && Number.isFinite(v) ? v : null; };

export function UditchMaterialForm({ value, categories, stock }: { value: UditchMaterialValue; categories: Opt[]; stock: { material: string; unit: string; qty: number }[] }) {
  const [kind, setKind] = useState<UdKind>(value.kind);
  const [pay, setPay] = useState(value.payAccount || "cash_lina");
  const [qty, setQty] = useState(value.quantity?.toString() ?? "");
  const [price, setPrice] = useState(value.price?.toString() ?? "");
  const [total, setTotal] = useState(value.total?.toString() ?? "");
  const [manual, setManual] = useState(Boolean(value.id && value.total));
  const auto = n(qty) != null && n(price) != null ? Math.round(n(qty)! * n(price)!) : null;
  const shown = manual ? total : auto != null ? String(auto) : "";
  return (
    <ActionForm action={saveUditchMaterial} className="form-section">
      {value.id && <input type="hidden" name="id" value={value.id} />}
      <div className="field full">
        <label>Jenis catatan</label>
        <div className="seg">
          {(Object.keys(UD_KIND_LABEL) as UdKind[]).map((k) => (
            <label key={k} className={`seg-btn${kind === k ? " is-on" : ""}`}><input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} /> {UD_KIND_LABEL[k]}</label>
          ))}
        </div>
      </div>
      <div className="form-grid">
        <div className="field"><label htmlFor="ud-date">Tanggal</label><input id="ud-date" type="date" name="moveDate" defaultValue={value.moveDate} required /></div>
        <div className="field"><label htmlFor="ud-prod">Untuk produk</label><Select id="ud-prod" name="forProduct" defaultValue={value.forProduct || ""} options={[{ value: "", label: "Pilih…" }, ...UD_PRODUCTS.map((p) => ({ value: p, label: p }))]} /></div>
        <div className="field"><label htmlFor="ud-mat">Bahan baku</label><input id="ud-mat" name="material" list="ud-mats" defaultValue={value.material} required placeholder="mis. Semen Bezt" /></div>
        <div className="field"><label htmlFor="ud-qty">{kind === "koreksi" ? "Selisih (minus = kurang)" : "Jumlah"} &amp; satuan</label>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}><input id="ud-qty" name="quantity" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} required style={{ maxWidth: 120 }} />
            <select name="unit" defaultValue={value.unit || "sak"} aria-label="Satuan">{UD_UNITS.map((u) => <option key={u}>{u}</option>)}</select></div>
        </div>
        {kind === "beli" ? (
          <>
            <div className="field"><label htmlFor="ud-sup">Pemasok</label><input id="ud-sup" name="supplier" defaultValue={value.supplier} required /></div>
            <div className="field"><label htmlFor="ud-price">Harga satuan (Rp)</label><input id="ud-price" name="price" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
            <div className="field"><label htmlFor="ud-total">Total (Rp) {!manual && <span className="help">otomatis</span>}</label><input id="ud-total" name="total" inputMode="numeric" value={shown} onChange={(e) => { setManual(true); setTotal(e.target.value); }} /></div>
            <div className="field"><label htmlFor="ud-pay">Pembayaran</label><Select id="ud-pay" name="payAccount" value={pay} onChange={setPay} options={[{ value: "cash_lina", label: "Cash Lina (tunai)" }, { value: "tf_lina", label: "TF Lina (transfer)" }, { value: "tempo", label: "Tempo → hutang U-Ditch" }]} /></div>
            {pay === "tempo" && <div className="field"><label htmlFor="ud-due">Jatuh tempo (opsional)</label><input id="ud-due" type="date" name="dueDate" defaultValue={value.dueDate} /></div>}
            <div className="field"><label htmlFor="ud-cat">Kategori biaya</label><Select id="ud-cat" name="category" defaultValue={value.category} searchable menuWidth={360} options={[{ value: "", label: "Otomatis dari nama bahan" }, ...categories]} /></div>
          </>
        ) : (
          <div className="field full small muted">Stok sekarang: {stock.length ? stock.map((s) => `${s.material} ${s.qty.toLocaleString("id-ID")} ${s.unit}`).join(" · ") : "belum ada"}</div>
        )}
        <div className="field full"><label htmlFor="ud-note">Catatan</label><input id="ud-note" name="note" defaultValue={value.note} /></div>
      </div>
      <datalist id="ud-mats">{[...new Set([...stock.map((s) => s.material), ...UD_MATERIALS])].map((m) => <option key={m} value={m} />)}</datalist>
      <div className="form-actions"><SubmitButton>{value.id ? "Simpan perubahan" : "Simpan"}</SubmitButton></div>
    </ActionForm>
  );
}
