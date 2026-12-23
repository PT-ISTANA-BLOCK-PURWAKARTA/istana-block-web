"use client";

// DO toko / material (tempo) — form buat/ubah DO & form ambil barang (surat jalan dari DO). 10/12/2026.
import { useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { Select } from "@/components/ui";
import { createDoPickup, saveDeliveryOrder } from "@/app/akuntansi/actions/deliveryOrders";
import { ItemButtonPicker } from "@/components/erp/ItemButtonPicker";

type Line = { name: string; unit: string; quantity: string; price: string; itemId: string };
type Opt = { value: string; label: string; name?: string; unit?: string };

export function DeliveryOrderForm({ initial, items }: {
  initial: { id?: string; doDate: string; customerName: string; customerPhone: string; address: string; terms: string; note: string; items: Line[] };
  items: Opt[];
}) {
  const [lines, setLines] = useState<Line[]>(initial.items.length ? initial.items : [{ name: "", unit: "pcs", quantity: "", price: "", itemId: "" }]);
  const set = (i: number, patch: Partial<Line>) => setLines((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  // Tombol pilih barang seperti invoice (22/12/2026, sama dengan app kirim): nama & satuan terisi otomatis.
  const pickOpts = items.filter((o) => o.name).map((o) => ({ value: o.value, name: o.name! }));
  const [manual, setManual] = useState<Set<number>>(new Set());
  const pick = (i: number, v: string) => { const o = items.find((x) => x.value === v); setManual((m) => { const n = new Set(m); n.delete(i); return n; }); set(i, { itemId: v, ...(o?.name ? { name: o.name } : {}), ...(o?.unit ? { unit: o.unit } : {}) }); };
  return (
    <ActionForm action={saveDeliveryOrder} className="form-section">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="items" value={JSON.stringify(lines)} />
      <div className="form-grid">
        <div className="field"><label htmlFor="do-name">Nama toko / perusahaan / material</label><input id="do-name" name="customerName" defaultValue={initial.customerName} required placeholder="Mis. Pd Simpang" /></div>
        <div className="field"><label htmlFor="do-date">Tanggal DO</label><input id="do-date" type="date" name="doDate" defaultValue={initial.doDate} required /></div>
        <div className="field"><label htmlFor="do-phone">No HP (opsional)</label><input id="do-phone" name="customerPhone" defaultValue={initial.customerPhone} /></div>
        <div className="field"><label htmlFor="do-terms">Terms</label><input id="do-terms" name="terms" defaultValue={initial.terms || "Tempo"} /></div>
        <div className="field full"><label htmlFor="do-addr">Alamat (opsional)</label><input id="do-addr" name="address" defaultValue={initial.address} /></div>
      </div>
      <h3 className="form-sub">Barang DO <span className="small muted">— qty kosong = tanpa batas (hanya dicatat yang diambil), harga opsional</span></h3>
      <div className="admin-table">
        <table>
          <thead><tr><th>Barang stok</th><th>Nama barang</th><th style={{ width: 100 }}>Qty DO</th><th style={{ width: 90 }}>Satuan</th><th style={{ width: 130 }}>Harga / satuan</th><th /></tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <td><ItemButtonPicker options={pickOpts} value={l.itemId} manual={manual.has(i)} onManual={() => { setManual((m) => new Set(m).add(i)); set(i, { itemId: "" }); }} onChange={(v) => pick(i, v)} />
                  <Select value={l.itemId} searchable menuWidth={360} options={[{ value: "", label: "— Pilih barang stok —" }, ...items]} onChange={(v: string) => (v ? pick(i, v) : set(i, { itemId: "" }))} /></td>
                <td><input value={l.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="Mis. Grass Block 8 cm" aria-label="Nama barang" /></td>
                <td><input inputMode="decimal" value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} aria-label="Qty DO" /></td>
                <td><input value={l.unit} onChange={(e) => set(i, { unit: e.target.value })} aria-label="Satuan" /></td>
                <td><input inputMode="numeric" value={l.price} onChange={(e) => set(i, { price: e.target.value })} aria-label="Harga" /></td>
                <td>{lines.length > 1 && <button type="button" className="link-btn" onClick={() => setLines((x) => x.filter((_, j) => j !== i))}>Hapus</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines((l) => [...l, { name: "", unit: "pcs", quantity: "", price: "", itemId: "" }])}>+ Tambah barang</button>
      <div className="field full"><label htmlFor="do-note">Catatan</label><input id="do-note" name="note" defaultValue={initial.note} /></div>
      <div className="form-actions"><SubmitButton>Simpan DO</SubmitButton></div>
    </ActionForm>
  );
}

export type PickupRow = { index: number; name: string; unit: string; quantity: number; taken: number; itemId: string };

export function DoPickupForm({ doId, rows, items, defaults }: { doId: string; rows: PickupRow[]; items: Opt[]; defaults: { date: string; address: string; siteContact: string } }) {
  const [lines, setLines] = useState(rows.map((r) => ({ index: r.index, qty: "", itemId: r.itemId })));
  const [mode, setMode] = useState<"kirim" | "ambil">("ambil");
  const set = (i: number, patch: Partial<(typeof lines)[number]>) => setLines((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <ActionForm action={createDoPickup} className="form-section">
      <input type="hidden" name="doId" value={doId} />
      <input type="hidden" name="lines" value={JSON.stringify(lines)} />
      <input type="hidden" name="mode" value={mode} />
      <div className="field">
        <label>Cara ambil</label>
        <div className="seg">
          <label className={`seg-btn${mode === "ambil" ? " is-on" : ""}`}><input type="radio" checked={mode === "ambil"} onChange={() => setMode("ambil")} /> Diambil sendiri di pabrik</label>
          <label className={`seg-btn${mode === "kirim" ? " is-on" : ""}`}><input type="radio" checked={mode === "kirim"} onChange={() => setMode("kirim")} /> Dikirim (jadi tugas sopir)</label>
        </div>
      </div>
      <div className="form-grid">
        <div className="field"><label htmlFor="dp-date">Tanggal</label><input id="dp-date" type="date" name="date" defaultValue={defaults.date} required /></div>
        {mode === "kirim" ? <>
          <div className="field full"><label htmlFor="dp-addr">Alamat kirim</label><textarea id="dp-addr" name="address" rows={2} defaultValue={defaults.address} required /></div>
          <div className="field"><label htmlFor="dp-site">Kontak di lokasi</label><input id="dp-site" name="siteContact" defaultValue={defaults.siteContact} /></div>
        </> : <div className="field"><label htmlFor="dp-recv">Diambil oleh (nama / plat mobil)</label><input id="dp-recv" name="receivedBy" placeholder="Mis. Ujang · T 1234 AB" /></div>}
        <div className="field full"><label htmlFor="dp-note">Catatan</label><input id="dp-note" name="note" placeholder="Tanpa harga" /></div>
      </div>
      <div className="admin-table">
        <table>
          <thead><tr><th>Barang DO</th><th>Barang stok yang keluar</th><th className="num">DO</th><th className="num">Sudah diambil</th><th style={{ width: 120 }}>Ambil sekarang</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.index}>
                <td>{r.name}</td>
                <td><Select defaultValue={r.itemId} searchable menuWidth={360} options={[{ value: "", label: "— Pilih barang stok —" }, ...items]} onChange={(v: string) => set(i, { itemId: v })} /></td>
                <td className="num">{r.quantity > 0 ? `${r.quantity.toLocaleString("id-ID")} ${r.unit}` : "—"}</td>
                <td className="num">{r.taken.toLocaleString("id-ID")} {r.unit}</td>
                <td><input inputMode="decimal" value={lines[i].qty} onChange={(e) => set(i, { qty: e.target.value })} aria-label={`Ambil ${r.name}`} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="help">Stok berkurang saat surat jalan ini dibuat. Tempo: tagihan dihitung dari barang yang sudah diambil.</p>
      <div className="form-actions"><SubmitButton>Buat surat jalan</SubmitButton></div>
    </ActionForm>
  );
}
