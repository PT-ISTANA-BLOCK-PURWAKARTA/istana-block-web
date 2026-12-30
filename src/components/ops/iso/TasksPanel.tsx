import Link from "next/link";
import { deleteIsoTask, setIsoTaskDone } from "@/app/operasional/actions/iso-tasks";
import { ConfirmAction } from "@/components/erp/ConfirmAction";
import { QcActionButton } from "@/components/ops/qc/QcActionButton";
import { ShareButton } from "@/components/team/ShareButton";
import { FORM_BY_CODE, type IsoCode } from "@/lib/ops/shared/isoForms";
import type { DayRange } from "@/lib/ops/shared/isoRecap";
import { dmy, isService, MUST_FILL, SERVICE_FORM, taskEditUrl, taskReminder, taskTitle, type IsoTask } from "@/lib/ops/shared/isoTasks";
import { isoUrl } from "./url";

type Props = {
  tasks: IsoTask[]; range: DayRange; userId: number; isOffice: boolean; /** Boleh mengatur pekerjaan form mana pun (manajer & pimpinan). */ canAll: boolean;
  /** Form yang sedang dibuka; kosong = ringkasan semua form. */
  code?: IsoCode;
  /** Boleh menambah/mengubah pekerjaan form ini. */
  canManage: boolean;
  /** Form wajib isi yang masih kosong pada periode ini. */
  empty: IsoCode[];
};

/** Daftar pekerjaan yang masih open: penanggung jawab, target, pengingat ke percakapan, dan tautan kalender. */
export function TasksPanel({ tasks, range, userId, isOffice, canAll, code, canManage, empty }: Props) {
  const list = code ? tasks.filter((t) => t.code === code) : tasks;
  // Pekerjaan milik sendiri di form lain ikut tampil: QC & mandor tidak punya tab Ringkasan.
  const open = tasks.filter((t) => t.open && (!code || t.code === code || t.pjId === userId));
  const closed = code ? list.filter((t) => !t.open).reverse().slice(0, 20) : [];
  const url = (c: IsoCode, extra?: Record<string, string>) => isoUrl({ range, tab: "form", code: c }, extra);
  // Sudah ada pekerjaannya = tidak perlu disebut dua kali.
  const holes = empty.filter((c) => (!code || c === code) && !open.some((t) => t.code === c));
  if (!code && !open.length && !holes.length) return null;
  return (
    <section className="admin-card iso-tasks" aria-labelledby="iso-tasks-h">
      <div className="card-head" style={{ marginBottom: 0 }}>
        <h2 id="iso-tasks-h" style={{ fontSize: 17 }}>Pekerjaan open <span className="cnt">{open.length + holes.length}</span></h2>
        {code && canManage && <Link href={code === SERVICE_FORM ? "/operasional/kalender/pekerjaan" : url(code, { aksi: "tugas" })} className="btn btn-ghost btn-sm">{code === SERVICE_FORM ? "+ Jadwal mesin" : "+ Pekerjaan"}</Link>}
      </div>
      {open.length + holes.length > 0 ? (
        <ul>
          {holes.map((c) => (
            <li key={c}>
              <div><b>{code ? "" : `${c} `}{FORM_BY_CODE[c].short}</b><span className="small muted">{MUST_FILL[c]!.note} Belum ada penanggung jawab.</span></div>
              <div className="iso-actions">
                {!code || canManage ? <Link href={url(c, code ? { aksi: "tugas", judul: MUST_FILL[c]!.judul } : undefined)} className="btn btn-blue btn-sm">{code ? "Pilih penanggung jawab" : "Buka form"}</Link> : null}
              </div>
            </li>
          ))}
          {open.map((t) => {
            const edit = t.code === code ? canManage : canAll;
            return (
              <li key={t.id}>
                <div>
                  <b>{taskTitle(t)}</b>
                  <span className="small muted">
                    {t.code !== code && <><Link href={url(t.code)}>{t.code} {FORM_BY_CODE[t.code].short}</Link> · </>}PJ {t.pj} · target {dmy(t.target)}{t.late && <b className="text-bahaya"> · TERLAMBAT</b>}
                  </span>
                  {t.catatan && <span className="small">{t.catatan}</span>}
                </div>
                <div className="iso-actions">
                  <ShareButton href={url(t.code)} label="Kirim pengingat" note={taskReminder(t)} />
                  {t.eventId && <Link href={`/operasional/kalender?acara=${t.eventId}`}>Kalender</Link>}
                  {(edit || t.pjId === userId) && <QcActionButton className="btn btn-ghost btn-sm text-sukses" label="✓ Selesai" confirmText={`Tandai selesai: ${taskTitle(t)}?`} action={setIsoTaskDone.bind(null, t.id, true)} />}
                  {edit && <Link href={isService(t.jenis) ? taskEditUrl(t.id) : url(t.code, { aksi: "tugas", id: t.id })}>Ubah</Link>}
                  {(isOffice || t.createdBy === userId) && <ConfirmAction action={deleteIsoTask.bind(null, t.id)} label="Hapus" confirmText={`Hapus pekerjaan "${t.judul}" beserta jadwalnya di kalender?`} />}
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className="small muted" style={{ margin: 0 }}>Tidak ada pekerjaan open untuk form ini.</p>}
      {closed.length > 0 && (
        <details>
          <summary className="small muted">{closed.length} pekerjaan selesai</summary>
          <ul>
            {closed.map((t) => (
              <li key={t.id}>
                <div><b>{taskTitle(t)}</b><span className="small muted">PJ {t.pj} · selesai {t.selesai ? dmy(t.selesai) : "-"}</span></div>
                {canManage && !isService(t.jenis) && <QcActionButton className="btn btn-ghost btn-sm" label="Buka lagi" action={setIsoTaskDone.bind(null, t.id, false)} />}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
