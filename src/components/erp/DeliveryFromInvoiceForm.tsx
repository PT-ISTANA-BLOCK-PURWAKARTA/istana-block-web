"use client";

// "Buat PO & sopir" dari invoice (sama dengan app kirim, 19/12/2026): PO + surat jalan + tugas sopir sekaligus.
// Jenis: dikirim sopir kita (sopir & kendaraan boleh langsung dipilih atau nanti), diambil tamu, atau kita sewa mobil
// (dua yang terakhir tanpa tugas sopir — surat jalan langsung selesai). Jumlah per barang ≤ sisa; baris jasa / ongkos tidak ikut.
import { useState, type FormEvent } from "react";
import { parseQty } from "@/lib/erp/util";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { Select } from "@/components/ui";
import { createDeliveryFromInvoice } from "@/app/akuntansi/actions/documents";
import type { DeliveryMode } from "@/lib/erp/deliveryMode";
import type { AssignOption } from "@/lib/ops/assignOptions";

export type DeliveryRow = { index: number; name: string; unit: string; quantity: number; scheduled: number; itemId: string; fixedItem: string | null };

const MODES: { key: DeliveryMode; label: string; help: string }[] = [
  { key: "kirim", label: "🚚 Dikirim sopir kita", help: "Jadi tugas di aplikasi Sopir. Pilih sopir & kendaraan sekarang, atau kosongkan dan tugaskan nanti dari surat jalan / Operasional." },
  { key: "ambil", label: "📦 Diambil tamu", help: "Tanpa sopir — surat jalan langsung selesai, barang keluar dari stok hari ini." },
  { key: "sewa", label: "🚛 Kita sewa mobil", help: "Dikirim pakai mobil sewaan (bukan sopir / mobil kita) — tanpa tugas sopir, surat jalan langsung selesai, barang keluar dari stok hari ini. Alamat kirim tetap diisi. Asal & biaya sewa hanya tercatat di riwayat, tidak tercetak di surat jalan." },
];

export function DeliveryFromInvoiceForm({ invoiceId, rows, items, unpaid, defaults, drivers, vehicles }: {
  invoiceId: string; rows: DeliveryRow[]; items: { value: string; label: string }[]; unpaid: boolean;
  defaults: { date: string; address: string; mapsUrl: string; siteContact: string };
  drivers: AssignOption[]; vehicles: AssignOption[];
}) {
  const [lines, setLines] = useState(rows.map((r) => ({ index: r.index, qty: String(Math.max(0, r.quantity - r.scheduled)), itemId: r.itemId })));
  const set = (i: number, patch: Partial<(typeof lines)[number]>) => setLines((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const [mode, setMode] = useState<DeliveryMode>("kirim");
  const [driverId, setDriverId] = useState("");
  const fillAll = () => setLines((l) => l.map((x, i) => ({ ...x, qty: String(Math.max(0, rows[i].quantity - rows[i].scheduled)) })));
  const clearAll = () => setLines((l) => l.map((x) => ({ ...x, qty: "0" })));
  const over = rows.map((r, i) => ({ r, q: parseQty(lines[i].qty), left: Math.max(0, r.quantity - r.scheduled) })).filter((x) => x.q > x.left + 1e-9);
  // Muat lebih dari sisa invoice (barang tambahan) boleh, setelah konfirmasi.
  const onSubmitCapture = (e: FormEvent) => {
    if (!over.length) return;
    const list = over.map((x) => `• ${x.r.name}: ${x.q.toLocaleString("id-ID")} ${x.r.unit} (sisa ${x.left.toLocaleString("id-ID")})`).join("\n");
    if (!window.confirm(`Jumlah melebihi sisa invoice (barang tambahan):\n${list}\n\nTetap buat PO & surat jalan?`)) { e.preventDefault(); e.stopPropagation(); }
  };
  const help = MODES.find((m) => m.key === mode)?.help;
  const submitLabel = mode === "ambil" ? "Buat PO · diambil tamu" : mode === "sewa" ? "Buat PO · sewa mobil" : driverId ? "Buat PO & tugaskan sopir" : "Buat PO";
  return (
    <div onSubmitCapture={onSubmitCapture}>
    <ActionForm action={createDeliveryFromInvoice} className="form-section">
      <input type="hidden" name="allowOver" value={over.length ? "1" : "0"} />
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <input type="hidden" name="lines" value={JSON.stringify(lines)} />
      <input type="hidden" name="mode" value={mode} />
      <div className="field">
        <label>Cara kirim</label>
        <div className="seg" role="radiogroup" aria-label="Cara kirim">
          {MODES.map((m) => <button key={m.key} type="button" role="radio" aria-checked={mode === m.key} className={mode === m.key ? "is-on" : undefined} onClick={() => setMode(m.key)}>{m.label}</button>)}
        </div>
        {help && <p className="help">{help}</p>}
      </div>
      <div className="form-grid">
        <div className="field"><label htmlFor="sj-date">Tanggal kirim</label><input id="sj-date" type="date" name="date" defaultValue={defaults.date} required /></div>
        {mode === "kirim" && <>
          <div className="field"><label htmlFor="sj-driver">Sopir</label><Select id="sj-driver" name="driverId" defaultValue="" searchable menuWidth={320} placeholder="Pilih sopir (atau nanti)" options={[{ value: "", label: "Pilih sopir (atau nanti)" }, ...drivers]} onChange={(v: string) => setDriverId(v)} /></div>
          <div className="field"><label htmlFor="sj-vehicle">Kendaraan (opsional)</label><Select id="sj-vehicle" name="vehicleId" defaultValue="" searchable menuWidth={320} placeholder="Pilih kendaraan" options={[{ value: "", label: "Pilih kendaraan (atau nanti)" }, ...vehicles]} /></div>
        </>}
        {mode === "ambil" ? <>
          <div className="field"><label htmlFor="sj-recv">Diambil oleh</label><input id="sj-recv" name="receivedBy" placeholder="Nama pengambil (kosong = nama pelanggan)" /></div>
          <div className="field"><label htmlFor="sj-plate">Plat nomor <span className="muted">(boleh kosong)</span></label><input id="sj-plate" name="extPlate" placeholder="Mis. T 8149 AH" /></div>
          <div className="field full"><label htmlFor="sj-note2">Catatan</label><input id="sj-note2" name="note" placeholder="mis. pakai mobil sendiri" /></div>
        </> : <>
          <div className="field full"><label htmlFor="sj-addr">Alamat kirim{mode === "kirim" ? " (untuk sopir)" : ""}</label><textarea id="sj-addr" name="address" rows={2} defaultValue={defaults.address} required /></div>
          <div className="field"><label htmlFor="sj-map">Tautan peta (opsional)</label><input id="sj-map" name="mapsUrl" defaultValue={defaults.mapsUrl} placeholder="https://maps.app.goo.gl/…" /></div>
          <div className="field"><label htmlFor="sj-site">Kontak di lokasi</label><input id="sj-site" name="siteContact" defaultValue={defaults.siteContact} placeholder="Nama · No. HP" /></div>
          {mode === "sewa" && <>
            <div className="field"><label htmlFor="sj-xdrv">Nama sopir sewaan <span className="muted">(boleh kosong)</span></label><input id="sj-xdrv" name="extDriver" /></div>
            <div className="field"><label htmlFor="sj-xplate">Plat nomor <span className="muted">(boleh kosong)</span></label><input id="sj-xplate" name="extPlate" placeholder="Mis. T 8149 AH" /></div>
            <div className="field"><label htmlFor="sj-vendor">Sewa dari <span className="muted">(boleh kosong)</span></label><input id="sj-vendor" name="rentalVendor" placeholder="Nama pemilik / rental" /></div>
            <div className="field"><label htmlFor="sj-cost">Biaya sewa (Rp) <span className="muted">(boleh kosong)</span></label><input id="sj-cost" name="rentalCost" inputMode="numeric" placeholder="Mis. 500.000" /></div>
          </>}
          <div className="field full"><label htmlFor="sj-note">{mode === "kirim" ? "Catatan untuk sopir" : "Catatan"}</label><input id="sj-note" name="note" placeholder="Tanpa harga — tercetak di surat jalan" /></div>
        </>}
      </div>
      <h3 className="form-sub">Barang yang dimuat <button type="button" className="link-btn" onClick={fillAll}>Semua sisa</button> · <button type="button" className="link-btn" onClick={clearAll}>Kosongkan</button></h3>
      <div className="admin-table">
        <table>
          <thead><tr><th>Barang di invoice</th><th>Barang stok yang keluar</th><th className="num">Invoice</th><th className="num">Sudah ada surat jalan</th><th className="num">Sisa</th><th style={{ width: 120 }}>Dikirim sekarang</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.index}>
                <td>{r.name}</td>
                <td>{r.fixedItem ?? <Select name={`item-${r.index}`} defaultValue={r.itemId} searchable menuWidth={360} options={[{ value: "", label: "— Pilih barang stok —" }, ...items]} onChange={(v: string) => set(i, { itemId: v })} />}</td>
                <td className="num">{r.quantity.toLocaleString("id-ID")} {r.unit}</td>
                <td className="num">{r.scheduled.toLocaleString("id-ID")}</td>
                <td className="num">{Math.max(0, r.quantity - r.scheduled).toLocaleString("id-ID")}</td>
                <td><input inputMode="decimal" style={parseQty(lines[i].qty) > Math.max(0, r.quantity - r.scheduled) + 1e-9 ? { background: "#fef3c7", borderColor: "#d97706" } : undefined} value={lines[i].qty} onChange={(e) => set(i, { qty: e.target.value })} aria-label={`Jumlah ${r.name}`} /></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="muted">Invoice ini hanya berisi jasa / ongkos — tidak ada barang yang dikirim.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="help">Stok berkurang saat PO & surat jalan ini dibuat. Jumlah boleh sebagian atau desimal (mis. 65,5 m²), juga boleh lebih dari sisa untuk barang tambahan (akan diminta konfirmasi); isi 0 untuk barang yang tidak ikut kali ini — sisanya bisa dikirim berikutnya. Baris jasa / ongkos (mis. jasa bongkar, ongkos kirim) tidak ikut dimuat.</p>
      {unpaid && <label className="check"><input type="checkbox" name="paymentConfirmed" /> Belum ada DP / pembayaran tercatat — saya setujui barang tetap dikirim</label>}
      <div className="form-actions"><SubmitButton>{submitLabel}</SubmitButton></div>
    </ActionForm>
    </div>
  );
}
