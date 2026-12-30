"use client";

import Link from "next/link";
import { useState } from "react";
import { saveIsoTask } from "@/app/operasional/actions/iso-tasks";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { DateField } from "@/components/ui";
import { isService, KIND_LABEL, REPEAT_OPTIONS, type IsoTask, type TaskKind } from "@/lib/ops/shared/isoTasks";

type Initial = Partial<Pick<IsoTask, "judul" | "mesin" | "ulang" | "pelaksana" | "target">> & { jam?: string; jamSelesai?: string; /** Baris F-IB-06 asal. */ recordId?: string };

/** Tambah/ubah pekerjaan & jadwal mesin: apa, siapa penanggung jawabnya, kapan. `kinds` = jenis yang boleh dipilih. */
export function TaskForm({ code = "", kinds, kind: first, forms = [], machines = [], task, initial = {}, people, today, back, cancel }: {
  code?: string; kinds: readonly TaskKind[]; kind: TaskKind; forms?: { code: string; short: string }[]; machines?: string[]; task?: IsoTask; initial?: Initial;
  people: { id: number; name: string; role: string }[]; today: string; back: string; cancel: string;
}) {
  const [kind, setKind] = useState<TaskKind>(first);
  const [target, setTarget] = useState(task?.target ?? initial.target ?? "");
  const service = isService(kind);
  const repeat = task?.ulang ?? initial.ulang ?? 0;
  const repeats = REPEAT_OPTIONS.some(([d]) => d === repeat) ? REPEAT_OPTIONS : [...REPEAT_OPTIONS, [repeat, `Tiap ${repeat} hari`] as [number, string]].sort((a, b) => a[0] - b[0]);
  return (
    <ActionForm action={saveIsoTask} className="form-section">
      <input type="hidden" name="id" value={task?.id ?? ""} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="jadwal" value={initial.recordId ?? ""} />
      {!forms.length && <input type="hidden" name="code" value={code} />}
      <div>
        <h2>{task ? "Ubah" : "Tambah"} {service ? "jadwal mesin" : "pekerjaan"}{!service && code ? ` · ${code}` : ""}</h2>
        <p className="small muted">{service ? "Setelah ditandai selesai, otomatis tercatat di form F-IB-06. Bila berulang, jadwal berikutnya langsung dibuat." : "Penanggung jawab mendapat pengingat sehari sebelumnya dan saat mulai."}</p>
      </div>
      {kinds.length > 1 ? (
        <div className="field">
          <span className="label">Jenis</span>
          <div className="cal-seg" role="radiogroup" aria-label="Jenis pekerjaan">
            {kinds.map((k) => <label key={k}><input type="radio" name="jenis" value={k} checked={kind === k} onChange={() => setKind(k)} />{KIND_LABEL[k]}</label>)}
          </div>
        </div>
      ) : <input type="hidden" name="jenis" value={kind} />}
      <div className="form-grid">
        {service && (
          <div className="field">
            <label htmlFor="tk-mesin">{kind === "kalibrasi" ? "Alat" : "Mesin"}</label>
            <input id="tk-mesin" name="mesin" required minLength={2} maxLength={60} list="tk-mesin-l" autoComplete="off" defaultValue={task?.mesin ?? initial.mesin ?? ""} placeholder={kind === "kalibrasi" ? "Contoh: Timbangan" : "Contoh: Mesin paving"} />
            <datalist id="tk-mesin-l">{machines.map((m) => <option key={m} value={m} />)}</datalist>
          </div>
        )}
        {kind === "cetakan" ? (
          <>
            <div className="field"><label htmlFor="tk-dari">Cetakan sekarang <span className="help">boleh kosong</span></label><input id="tk-dari" name="dari" maxLength={50} defaultValue={task?.dari ?? ""} placeholder="Contoh: bata 8 cm" /></div>
            <div className="field"><label htmlFor="tk-ke">Diganti ke</label><input id="tk-ke" name="ke" required minLength={2} maxLength={50} defaultValue={task?.ke ?? ""} placeholder="Contoh: bata 6 cm" /></div>
          </>
        ) : (
          <div className={`field${service ? "" : " span-2"}`}><label htmlFor="tk-judul">Pekerjaan</label><input id="tk-judul" name="judul" required minLength={3} maxLength={120} defaultValue={task?.judul ?? initial.judul ?? ""} placeholder={kind === "maintenance" ? "Contoh: Ganti oli dan cek baut" : undefined} /></div>
        )}
        {!service && forms.length > 0 && (
          <div className="field"><label htmlFor="tk-form">Form ISO terkait</label>
            <select id="tk-form" name="code" required defaultValue=""><option value="" disabled>Pilih form</option>{forms.map((f) => <option key={f.code} value={f.code}>{f.code} {f.short}</option>)}</select>
          </div>
        )}
        <div className="field">
          <label htmlFor="tk-pj">Penanggung jawab</label>
          <select id="tk-pj" name="pj" required defaultValue={people.some((p) => p.id === task?.pjId) ? task!.pjId : ""}>
            <option value="" disabled>Pilih orang</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role})</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="tk-target">Tanggal</label><DateField id="tk-target" name="target" value={target} onChange={setTarget} min={task ? undefined : today} required /></div>
        <div className="field"><label htmlFor="tk-jam">Jam mulai (WIB)</label><input id="tk-jam" name="jam" type="time" required defaultValue={initial.jam ?? "08:00"} /></div>
        <div className="field"><label htmlFor="tk-jam2">Jam selesai (WIB)</label><input id="tk-jam2" name="jamSelesai" type="time" defaultValue={initial.jamSelesai ?? "09:00"} /></div>
        {service && (
          <>
            <div className="field"><label htmlFor="tk-ulang">Ulangi setelah selesai</label><select id="tk-ulang" name="ulang" defaultValue={repeat}>{repeats.map(([d, l]) => <option key={d} value={d}>{l}</option>)}</select></div>
            <div className="field"><label htmlFor="tk-pel">Pelaksana</label><select id="tk-pel" name="pelaksana" defaultValue={(task?.pelaksana ?? initial.pelaksana) === "Vendor" ? "Vendor" : "Internal"}><option value="Internal">Internal</option><option value="Vendor">Vendor</option></select></div>
          </>
        )}
      </div>
      <div className="field"><label htmlFor="tk-cat">Catatan (boleh kosong)</label><textarea id="tk-cat" name="catatan" rows={2} maxLength={500} defaultValue={task?.catatan ?? ""} /></div>
      <div className="form-actions"><SubmitButton>Simpan</SubmitButton><Link href={cancel} className="btn btn-ghost">Batal</Link></div>
    </ActionForm>
  );
}
