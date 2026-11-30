"use client";

// Form hutang U-Ditch & pembayarannya (Hutang Piutang U-Ditch, Anak Perusahaan).
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { Select } from "@/components/ui";
import type { FormState } from "@/components/admin/FormMessage";
import { payDebt, saveDebt } from "@/app/anak-usaha/(panel)/hutang-piutang/actions";

type FormAction = (prev: FormState, form: FormData) => Promise<FormState>;

type Opt = { value: string; label: string; group?: string };
export type DebtValue = { id?: string; debtDate: string; supplier: string; description: string; amount: number | null; dueDate: string; category: string; note: string };

/** Dipakai Hutang U-Ditch (bawaan) dan Hutang Ekspedisi (action sendiri, tanpa kategori). */
export function DebtForm({ value, categories, action = saveDebt }: { value: DebtValue; categories?: Opt[]; action?: FormAction }) {
  return (
    <ActionForm action={action} className="form-section">
      {value.id && <input type="hidden" name="id" value={value.id} />}
      <div className="form-grid">
        <div className="field"><label htmlFor="hd-date">Tanggal hutang</label><input id="hd-date" type="date" name="debtDate" defaultValue={value.debtDate} required /></div>
        <div className="field"><label htmlFor="hd-due">Jatuh tempo (opsional)</label><input id="hd-due" type="date" name="dueDate" defaultValue={value.dueDate} /></div>
        <div className="field"><label htmlFor="hd-sup">Pemasok / pihak</label><input id="hd-sup" name="supplier" defaultValue={value.supplier} required placeholder="mis. Toko Bangunan Jaya" /></div>
        <div className="field"><label htmlFor="hd-amt">Jumlah hutang (Rp)</label><input id="hd-amt" name="amount" inputMode="numeric" defaultValue={value.amount ?? ""} required /></div>
        <div className="field full"><label htmlFor="hd-desc">Keterangan</label><input id="hd-desc" name="description" defaultValue={value.description} placeholder="mis. Semen 100 sak, nota 0123" /></div>
        {categories && <div className="field"><label htmlFor="hd-cat">Kategori biaya</label><Select id="hd-cat" name="category" defaultValue={value.category} searchable menuWidth={360} options={[{ value: "", label: "Belum dikategorikan" }, ...categories]} /></div>}
        <div className="field"><label htmlFor="hd-note">Catatan</label><input id="hd-note" name="note" defaultValue={value.note} /></div>
      </div>
      <div className="form-actions"><SubmitButton>{value.id ? "Simpan perubahan" : "Simpan hutang"}</SubmitButton></div>
    </ActionForm>
  );
}

const LINA = [{ value: "tf_lina", label: "TF Lina (transfer)" }, { value: "cash_lina", label: "Cash Lina (tunai)" }];

export function DebtPayForm({ debtId, remaining, today, action = payDebt, accounts = LINA }: { debtId: string; remaining: number; today: string; action?: FormAction; accounts?: { value: string; label: string }[] }) {
  return (
    <ActionForm action={action} className="form-section">
      <input type="hidden" name="debtId" value={debtId} />
      <div className="form-grid">
        <div className="field"><label htmlFor="hp-date">Tanggal bayar</label><input id="hp-date" type="date" name="payDate" defaultValue={today} required /></div>
        <div className="field"><label htmlFor="hp-amt">Jumlah bayar (Rp)</label><input id="hp-amt" name="amount" inputMode="numeric" defaultValue={Math.round(remaining)} required /></div>
        <div className="field"><label htmlFor="hp-acc">Dibayar dari</label><Select id="hp-acc" name="account" defaultValue={accounts[0]?.value} options={accounts} /></div>
        <div className="field"><label htmlFor="hp-note">Catatan</label><input id="hp-note" name="note" placeholder="mis. cicilan ke-2" /></div>
      </div>
      <div className="form-actions"><SubmitButton>Catat pembayaran</SubmitButton></div>
    </ActionForm>
  );
}
