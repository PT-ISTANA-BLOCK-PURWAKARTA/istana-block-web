"use client";

// Surat jalan dari invoice (Keuangan): jumlah dikirim per barang (≤ sisa), barang stok yang keluar, alamat kirim.
// Sopir & armada ditugaskan Operasional setelah surat jalan dibuat.
import { useState, type FormEvent } from "react";
import { parseQty } from "@/lib/erp/util";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { Select } from "@/components/ui";
import { createDeliveryFromInvoice } from "@/app/akuntansi/actions/documents";

export type DeliveryRow = { index: number; name: string; unit: string; quantity: number; scheduled: number; itemId: string; fixedItem: string | null };

export function DeliveryFromInvoiceForm({ invoiceId, rows, items, unpaid, defaults }: {
  invoiceId: string; rows: DeliveryRow[]; items: { value: string; label: string }[]; unpaid: boolean;
  defaults: { date: string; address: string; mapsUrl: string; siteContact: string };
}) {
  const [lines, setLines] = useState(rows.map((r) => ({ index: r.index, qty: String(Math.max(0, r.quantity - r.scheduled)), itemId: r.itemId })));
  const set = (i: number, patch: Partial<(typeof lines)[number]>) => setLines((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const [mode, setMode] = useState<"kirim" | "ambil">("kirim");
  const fillAll = () => setLines((l) => l.map((x, i) => ({ ...x, qty: String(Math.max(0, rows[i].quantity - rows[i].scheduled)) })));
  const clearAll = () => setLines((l) => l.map((x) => ({ ...x, qty: "0" })));
  const over = rows.map((r, i) => ({ r, q: parseQty(lines[i].qty), left: Math.max(0, r.quantity - r.scheduled) })).filter((x) => x.q > x.left + 1e-9);
  // Muat lebih dari sisa invoice (barang tambahan) boleh, setelah konfirmasi.
  const onSubmitCapture = (e: FormEvent) => {
    if (!over.length) return;
    const list = over.map((x) => `• ${x.r.name}: ${x.q.toLocaleString("id-ID")} ${x.r.unit} (sisa ${x.left.toLocaleString("id-ID")})`).join("\n");
    if (!window.confirm(`Jumlah melebihi sisa invoice (barang tambahan):\n${list}\n\nTetap buat surat jalan?`)) { e.preventDefault(); e.stopPropagation(); }
  };
  return (
    <div onSubmitCapture={onSubmitCapture}>
    <ActionForm action={createDeliveryFromInvoice} className="form-section">
      <input type="hidden" name="allowOver" value={over.length ? "1" : "0"} />
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <input type="hidden" name="lines" value={JSON.stringify(lines)} />
      <input type="hidden" name="mode" value={mode} />
      <div className="field">
        <label>Jenis surat jalan</label>
        <div className="seg">
          <label className={`seg-btn${mode === "kirim" ? " is-on" : ""}`}><input type="radio" checked={mode === "kirim"} onChange={() => setMode("kirim")} /> Dikirim (jadi tugas sopir)</label>
          <label className={`seg-btn${mode === "ambil" ? " is-on" : ""}`}><input type="radio" checked={mode === "ambil"} onChange={() => setMode("ambil")} /> Diambil tamu di pabrik</label>
        </div>
      </div>
      <div className="form-grid">
        <div className="field"><label htmlFor="sj-date">Tanggal kirim</label><input id="sj-date" type="date" name="date" defaultValue={defaults.date} required /></div>
        {mode === "kirim" ? <>
          <div className="field full"><label htmlFor="sj-addr">Alamat kirim (untuk sopir)</label><textarea id="sj-addr" name="address" rows={2} defaultValue={defaults.address} required /></div>
          <div className="field"><label htmlFor="sj-map">Tautan peta (opsional)</label><input id="sj-map" name="mapsUrl" defaultValue={defaults.mapsUrl} placeholder="https://maps.app.goo.gl/…" /></div>
          <div className="field"><label htmlFor="sj-site">Kontak di lokasi</label><input id="sj-site" name="siteContact" defaultValue={defaults.siteContact} placeholder="Nama · No. HP" /></div>
          <div className="field full"><label htmlFor="sj-note">Catatan untuk sopir</label><input id="sj-note" name="note" placeholder="Tanpa harga — sopir tidak melihat nominal" /></div>
        </> : <>
          <div className="field"><label htmlFor="sj-recv">Diambil oleh</label><input id="sj-recv" name="receivedBy" placeholder="Nama pengambil (kosong = nama pelanggan)" /></div>
          <div className="field"><label htmlFor="sj-note2">Catatan</label><input id="sj-note2" name="note" placeholder="mis. pakai mobil sendiri, plat …" /></div>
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
          </tbody>
        </table>
      </div>
      <p className="help">Stok berkurang saat surat jalan ini dibuat. Jumlah boleh sebagian atau desimal (mis. 65,5 m²), juga boleh lebih dari sisa untuk barang tambahan (akan diminta konfirmasi); isi 0 untuk barang yang tidak ikut kali ini — sisanya bisa dibuat surat jalan berikutnya. {mode === "ambil" ? "Diambil tamu: surat jalan langsung selesai, tanpa tugas sopir." : "Setelah dibuat, sopir & armada ditugaskan dari surat jalan ini."}</p>
      {unpaid && <label className="check"><input type="checkbox" name="paymentConfirmed" /> Belum ada DP / pembayaran tercatat — saya setujui barang tetap dikirim</label>}
      <div className="form-actions"><SubmitButton>Buat surat jalan</SubmitButton></div>
    </ActionForm>
    </div>
  );
}
