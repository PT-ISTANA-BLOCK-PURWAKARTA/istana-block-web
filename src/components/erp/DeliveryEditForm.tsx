"use client";

// Form ubah surat jalan (Keuangan): tanggal, catatan, jumlah & barang stok per baris. 10/12/2026.
import { useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { Select } from "@/components/ui";
import { updateDeliveryNote } from "@/app/akuntansi/actions/deliveryEdit";

export type EditLine = { orderLineId: string; name: string; unit: string; itemId: string; qty: string };

export function DeliveryEditForm({ id, date, note, lines: initial, items }: { id: string; date: string; note: string; lines: EditLine[]; items: { value: string; label: string }[] }) {
  const [lines, setLines] = useState(initial);
  const set = (i: number, patch: Partial<EditLine>) => setLines((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <ActionForm action={updateDeliveryNote} className="form-section">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="lines" value={JSON.stringify(lines)} />
      <div className="form-grid">
        <div className="field"><label htmlFor="sj-date">Tanggal surat jalan</label><input id="sj-date" type="date" name="date" defaultValue={date} required /></div>
        <div className="field full"><label htmlFor="sj-note">Catatan</label><input id="sj-note" name="note" defaultValue={note} /></div>
      </div>
      <div className="admin-table">
        <table>
          <thead><tr><th>Barang (PO)</th><th>Barang stok yang keluar</th><th style={{ width: 130 }}>Jumlah</th></tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.orderLineId}>
                <td>{l.name}</td>
                <td><Select defaultValue={l.itemId} searchable menuWidth={360} options={items} onChange={(v: string) => set(i, { itemId: v })} /></td>
                <td><input inputMode="decimal" value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} aria-label={`Jumlah ${l.name}`} /> <span className="small muted">{l.unit}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="help">Jumlah 0 = barang itu tidak ikut di surat jalan ini. Stok keluar & jumlah di invoice (Kirim ke-n) ikut disamakan. Barang reject: pilih barang &quot;Reject …&quot; di kolom barang stok.</p>
      <div className="form-actions"><SubmitButton>Simpan perubahan</SubmitButton></div>
    </ActionForm>
  );
}
