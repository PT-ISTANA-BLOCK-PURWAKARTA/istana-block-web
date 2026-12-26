"use client";

import { useEffect, useRef, useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { printPageToPdf } from "@/lib/pagePdf";
import { sendMail } from "./actions";

export type ComposeValue = { from: string; to: string; cc: string; subject: string; body: string; replyTo: string };

/** Halaman cetak yang otomatis dijadikan PDF dan dilampirkan (mis. surat pesanan). */
export type AutoPdf = { url: string; name: string };

/** Tulis / balas email: Dari (kotak surat Anda), Kepada, Cc, Subjek, Pesan, Lampiran. */
export function ComposeForm({ boxes, value, sendReady, autoPdf }: { boxes: { address: string; name: string }[]; value: ComposeValue; sendReady: boolean; autoPdf?: AutoPdf }) {
  const files = useRef<HTMLInputElement>(null);
  const [pdf, setPdf] = useState<{ state: "tidak" | "buat" | "jadi" | "gagal"; link?: string }>({ state: autoPdf ? "buat" : "tidak" });
  const url = autoPdf?.url, name = autoPdf?.name;
  useEffect(() => {
    if (!url || !name) return;
    let live = true, link = "";
    setPdf({ state: "buat" });
    printPageToPdf(url, name).then((file) => {
      if (!live || !files.current) return;
      const dt = new DataTransfer();
      for (const f of files.current.files ?? []) if (f.name !== name) dt.items.add(f);
      dt.items.add(file);
      files.current.files = dt.files;
      link = URL.createObjectURL(file);
      setPdf({ state: "jadi", link });
    }).catch(() => { if (live) setPdf({ state: "gagal" }); });
    return () => { live = false; if (link) URL.revokeObjectURL(link); };
  }, [url, name]);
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
      <div className="field"><label htmlFor="m-files">Lampiran (maks. 10 MB)</label><input ref={files} id="m-files" type="file" name="files" multiple />
        {pdf.state === "buat" && <p className="small muted" role="status">Menyiapkan PDF {name}…</p>}
        {pdf.state === "jadi" && <p className="small" role="status">✅ {name} sudah terlampir. <a href={pdf.link} target="_blank" rel="noopener">Lihat PDF</a> <span className="muted">Memilih berkas lain akan mengganti lampiran ini; pilih beberapa sekaligus bila perlu.</span></p>}
        {pdf.state === "gagal" && <p className="alert alert-warn" role="alert">PDF surat gagal dibuat otomatis. <a href={url} target="_blank" rel="noopener">Buka suratnya</a>, simpan sebagai PDF, lalu lampirkan di sini.</p>}
      </div>
      <div style={{ display: "flex", gap: 8 }}>{pdf.state === "buat" ? <button type="button" className="btn btn-primary" disabled>Menyiapkan PDF…</button> : <SubmitButton className="btn btn-primary" pendingText="Mengirim…">Kirim</SubmitButton>}</div>
    </ActionForm>
  );
}
