"use client";

// Form pengajuan pembayaran termin (20/12/2026, sama dengan app kirim): termin ke-n, persen dari nilai kontrak atau nominal,
// tanggal, uraian & keterangan. Setelah tersimpan, dokumen "PENGAJUAN PEMBAYARAN TERMIN KE-N" bisa dicetak.
import { useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { saveInvoiceTermin } from "@/app/akuntansi/actions/documents";

export type TerminFormValue = { original?: number; no: number; mode: "persen" | "nominal"; percent: string; amount: string; requestedAt: string; label: string; note: string };

const rp = (v: number) => `Rp ${Math.round(v).toLocaleString("id-ID")}`;

export function InvoiceTerminForm({ id, grandTotal, othersByNo, initial, labelHint }: { id: string; grandTotal: number; othersByNo: Record<number, number>; initial: TerminFormValue; labelHint: string }) {
  const [f, setF] = useState(initial);
  const percent = Number(f.percent.replace(",", "."));
  const amount = f.mode === "persen" ? (Number.isFinite(percent) && percent > 0 ? Math.round((grandTotal * percent) / 100) : 0) : Number(f.amount.replace(/[^\d]/g, "")) || 0;
  const others = Object.entries(othersByNo).filter(([n]) => Number(n) !== f.no && Number(n) !== f.original).reduce((s, [, v]) => s + v, 0);
  const over = others + amount > grandTotal + Object.keys(othersByNo).length + 1;
  return (
    <ActionForm action={saveInvoiceTermin} className="form-section">
      <input type="hidden" name="id" value={id} />
      {f.original ? <input type="hidden" name="original" value={f.original} /> : null}
      <input type="hidden" name="mode" value={f.mode} />
      <h3 className="form-sub">{f.original ? `Ubah termin ke-${f.original}` : `Pengajuan termin ke-${f.no}`}</h3>
      <div className="form-grid">
        <div className="field"><label htmlFor="tm-no">Termin ke-</label><input id="tm-no" name="no" inputMode="numeric" value={f.no || ""} onChange={(e) => setF({ ...f, no: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></div>
        <div className="field"><label htmlFor="tm-day">Tanggal pengajuan</label><input id="tm-day" name="requestedAt" type="date" value={f.requestedAt} onChange={(e) => setF({ ...f, requestedAt: e.target.value })} /></div>
        <div className="field"><label htmlFor="tm-mode">Dihitung dari</label>
          <select id="tm-mode" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value === "nominal" ? "nominal" : "persen", amount: e.target.value === "nominal" && amount ? String(amount) : f.amount })}>
            <option value="persen">Persen dari nilai kontrak</option><option value="nominal">Nominal (Rp)</option>
          </select>
        </div>
        {f.mode === "persen"
          ? <div className="field"><label htmlFor="tm-pct">Persen (%)</label><input id="tm-pct" name="percent" inputMode="decimal" value={f.percent} onChange={(e) => setF({ ...f, percent: e.target.value })} /></div>
          : <div className="field"><label htmlFor="tm-amt">Nominal (Rp)</label><input id="tm-amt" name="amount" inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>}
        <div className="field span-2"><label htmlFor="tm-label">Uraian termin</label><input id="tm-label" name="label" value={f.label} placeholder={labelHint} onChange={(e) => setF({ ...f, label: e.target.value })} /></div>
        <div className="field span-2"><label htmlFor="tm-note">Keterangan (opsional)</label><input id="tm-note" name="note" value={f.note} placeholder="mis. progres pekerjaan 50%" onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
      </div>
      <p className="small">
        {amount > 0 ? <>Termin ini <b>{rp(amount)}</b>{f.mode === "nominal" && grandTotal ? ` (${(Math.round((amount / grandTotal) * 10000) / 100).toLocaleString("id-ID")}%)` : ""} · total termin {rp(others + amount)} dari {rp(grandTotal)} · sisa nilai kontrak <b>{rp(Math.max(0, grandTotal - others - amount))}</b></> : "Isi persen atau nominal."}
        {over && <b style={{ color: "#b42318" }}> · melebihi grand total</b>}
      </p>
      <SubmitButton>Simpan pengajuan</SubmitButton>
    </ActionForm>
  );
}
