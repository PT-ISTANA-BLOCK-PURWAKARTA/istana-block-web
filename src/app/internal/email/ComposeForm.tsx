"use client";

import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { sendMail } from "./actions";

export type ComposeValue = { from: string; to: string; cc: string; subject: string; body: string; replyTo: string };

/** Tulis / balas email: Dari (kotak surat Anda), Kepada, Cc, Subjek, Pesan, Lampiran. */
export function ComposeForm({ boxes, value, sendReady }: { boxes: { address: string; name: string }[]; value: ComposeValue; sendReady: boolean }) {
  return (
    <ActionForm action={sendMail} className="mail-compose">
      <input type="hidden" name="replyTo" value={value.replyTo} />
      {!sendReady && <p className="alert alert-warn">Pengiriman email belum aktif (Cloudflare Email Sending belum disambungkan). Email masuk sudah bisa dibaca; tombol Kirim akan menampilkan pesan ini sampai diaktifkan.</p>}
      <div className="field"><label htmlFor="m-from">Dari</label>
        <select id="m-from" name="from" defaultValue={value.from}>{boxes.map((b) => <option key={b.address} value={b.address}>{b.name ? `${b.name} <${b.address}>` : b.address}</option>)}</select>
      </div>
      <div className="field"><label htmlFor="m-to">Kepada</label><input id="m-to" name="to" defaultValue={value.to} placeholder="alamat@contoh.com (pisahkan dengan koma)" required /></div>
      <div className="field"><label htmlFor="m-cc">Cc</label><input id="m-cc" name="cc" defaultValue={value.cc} placeholder="opsional" /></div>
      <div className="field"><label htmlFor="m-subj">Subjek</label><input id="m-subj" name="subject" defaultValue={value.subject} maxLength={500} required /></div>
      <div className="field"><label htmlFor="m-body">Pesan</label><textarea id="m-body" name="body" defaultValue={value.body} rows={14} required /></div>
      <div className="field"><label htmlFor="m-files">Lampiran (maks. 10 MB)</label><input id="m-files" type="file" name="files" multiple /></div>
      <div style={{ display: "flex", gap: 8 }}><SubmitButton className="btn btn-primary" pendingText="Mengirim…">Kirim</SubmitButton></div>
    </ActionForm>
  );
}
