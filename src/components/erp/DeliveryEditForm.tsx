"use client";

// Form ubah surat jalan (Keuangan): tanggal, catatan, jumlah & barang stok per baris. 10/12/2026.
// 19/12/2026 (sama dengan app kirim): surat jalan = tugas sopir — selama truk belum berangkat, sopir, kendaraan & alamat kirim
// juga bisa diubah di sini dan langsung terlihat di aplikasi Sopir.
import { useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { Select } from "@/components/ui";
import { updateDeliveryNote } from "@/app/akuntansi/actions/deliveryEdit";
import type { AssignOption } from "@/lib/ops/assignOptions";

export type EditLine = { orderLineId: string; name: string; unit: string; itemId: string; qty: string };
export type EditAssign = { driverId: string; vehicleId: string; drivers: AssignOption[]; vehicles: AssignOption[] };
export type EditAddress = { address: string; mapsUrl: string; siteContact: string; sharedCount: number };

export function DeliveryEditForm({ id, date, note, lines: initial, items, assign, address }: {
  id: string; date: string; note: string; lines: EditLine[]; items: { value: string; label: string }[];
  assign?: EditAssign; address?: EditAddress;
}) {
  const [lines, setLines] = useState(initial);
  const set = (i: number, patch: Partial<EditLine>) => setLines((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <ActionForm action={updateDeliveryNote} className="form-section">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="lines" value={JSON.stringify(lines)} />
      <div className="form-grid">
        <div className="field"><label htmlFor="sj-date">Tanggal surat jalan</label><input id="sj-date" type="date" name="date" defaultValue={date} required /></div>
        {assign && <>
          <div className="field"><label htmlFor="sj-driver">Sopir</label><Select id="sj-driver" name="driverId" defaultValue={assign.driverId} searchable menuWidth={320} placeholder="Belum ditugaskan" options={[{ value: "", label: "Belum ditugaskan" }, ...assign.drivers]} /></div>
          <div className="field"><label htmlFor="sj-vehicle">Kendaraan</label><Select id="sj-vehicle" name="vehicleId" defaultValue={assign.vehicleId} searchable menuWidth={320} placeholder="Belum ditentukan" options={[{ value: "", label: "Belum ditentukan" }, ...assign.vehicles]} /></div>
        </>}
        {address && <>
          <div className="field full"><label htmlFor="sj-addr">Alamat kirim (untuk sopir){address.sharedCount > 1 ? <span className="muted"> — berlaku untuk {address.sharedCount} surat jalan aktif PO ini</span> : null}</label><textarea id="sj-addr" name="address" rows={2} defaultValue={address.address} required /></div>
          <div className="field"><label htmlFor="sj-map">Tautan peta (opsional)</label><input id="sj-map" name="mapsUrl" defaultValue={address.mapsUrl} placeholder="https://maps.app.goo.gl/…" /></div>
          <div className="field"><label htmlFor="sj-site">Kontak di lokasi</label><input id="sj-site" name="siteContact" defaultValue={address.siteContact} placeholder="Nama · No. HP" /></div>
        </>}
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
      <p className="help">Jumlah 0 = barang itu tidak ikut di surat jalan ini. Stok keluar & jumlah di invoice (Kirim ke-n) ikut disamakan. Barang reject: pilih barang &quot;Reject …&quot; di kolom barang stok.{assign ? " Surat jalan ini juga tugas sopir: perubahan barang, tanggal, sopir, kendaraan & alamat langsung terlihat di aplikasi Sopir (sopir baru / lama diberi tahu)." : ""}</p>
      <div className="form-actions"><SubmitButton>Simpan perubahan</SubmitButton></div>
    </ActionForm>
  );
}
