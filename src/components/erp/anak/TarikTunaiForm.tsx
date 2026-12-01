"use client";

// Form Tarik Tunai (ATM) / pindah dana rekening → kas laci. Satu isian → dua baris otomatis (rekening keluar, kas masuk).
import Link from "next/link";
import { ActionForm } from "@/components/admin/ActionForm";
import type { FormState } from "@/components/admin/FormMessage";
import { SubmitButton } from "@/components/admin/SubmitButton";

export function TarikTunaiForm({ action, from, to, back, today, pics }: { action: (prev: FormState, form: FormData) => Promise<FormState>; from: string; to: string; back: string; today: string; pics: string[] }) {
  return (
    <ActionForm action={action} className="form-section" style={{ maxWidth: 720 }}>
      <p className="small" style={{ margin: "0 0 10px" }}>Saldo pindah dari <b>{from}</b> ke <b>{to}</b>. Dicatat dua baris sekaligus, jadi saldo keduanya langsung benar.</p>
      <div className="form-grid">
        <div className="field"><label htmlFor="tt-date">Tanggal</label><input id="tt-date" type="date" name="date" defaultValue={today} required /></div>
        <div className="field"><label htmlFor="tt-amt">Jumlah (Rp)</label><input id="tt-amt" name="amount" inputMode="numeric" required placeholder="mis. 500.000" /></div>
        <div className="field full"><label htmlFor="tt-item">Keterangan</label><input id="tt-item" name="item" defaultValue="Tarik tunai ATM" maxLength={300} placeholder="mis. ATM Cihuni" /></div>
        <div className="field"><label htmlFor="tt-party">Diambil oleh</label><input id="tt-party" name="party" maxLength={120} placeholder="mis. Dodo" /></div>
        <div className="field"><label htmlFor="tt-pic">PIC</label><select id="tt-pic" name="pic" defaultValue=""><option value="">-</option>{pics.map((p) => <option key={p}>{p}</option>)}</select></div>
      </div>
      <div className="form-actions" style={{ display: "flex", gap: 8 }}><SubmitButton className="btn btn-primary btn-sm" pendingText="Menyimpan…">Rekam tarik tunai</SubmitButton><Link href={back} className="btn btn-ghost btn-sm">Batal</Link></div>
    </ActionForm>
  );
}
