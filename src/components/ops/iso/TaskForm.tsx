"use client";

import Link from "next/link";
import { useState } from "react";
import { saveIsoTask } from "@/app/operasional/actions/iso-tasks";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { DateField } from "@/components/ui";
import type { IsoTask } from "@/lib/ops/shared/isoTasks";

/** Tambah/ubah pekerjaan open: apa, siapa penanggung jawabnya, kapan targetnya. */
export function TaskForm({ code, task, judul = "", people, today, back }: { code: string; task?: IsoTask; judul?: string; people: { id: number; name: string; role: string }[]; today: string; back: string }) {
  const [target, setTarget] = useState(task?.target ?? "");
  return (
    <ActionForm action={saveIsoTask} className="form-section">
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="id" value={task?.id ?? ""} />
      <input type="hidden" name="back" value={back} />
      <div>
        <h2>{task ? "Ubah pekerjaan" : "Pekerjaan baru"} · {code}</h2>
        <p className="small muted">Masuk ke kalender penanggung jawab jam 08.00, dengan pengingat sehari sebelumnya dan pada hari itu.</p>
      </div>
      <div className="field"><label htmlFor="tk-judul">Pekerjaan</label><input id="tk-judul" name="judul" required minLength={3} maxLength={120} defaultValue={task?.judul ?? judul} /></div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="tk-pj">Penanggung jawab</label>
          <select id="tk-pj" name="pj" required defaultValue={task?.pjId || ""}>
            <option value="" disabled>Pilih orang</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role})</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="tk-target">Target tanggal</label><DateField id="tk-target" name="target" value={target} onChange={setTarget} min={task ? undefined : today} required /></div>
      </div>
      <div className="field"><label htmlFor="tk-cat">Catatan (boleh kosong)</label><textarea id="tk-cat" name="catatan" rows={2} maxLength={500} defaultValue={task?.catatan ?? ""} /></div>
      <div className="form-actions"><SubmitButton>Simpan</SubmitButton><Link href={back} className="btn btn-ghost">Batal</Link></div>
    </ActionForm>
  );
}
