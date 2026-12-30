"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { deleteIsoTask, setIsoTaskDone } from "@/app/operasional/actions/iso-tasks";
import { deleteEvent, moveEvent } from "@/app/operasional/actions/calendar";
import { ConfirmAction } from "@/components/erp/ConfirmAction";
import { QcActionButton } from "@/components/ops/qc/QcActionButton";
import { taskEditUrl } from "@/lib/ops/shared/isoTasks";
import { EVENT_TYPES, hasResult, TASK_TYPES, monthGrid, monthLabel, occursOn, reminderText, shiftMonth, TYPE_LABEL, wibKey, wibTime, whenText, longDay, type CalType, type EventView } from "./common";
import { downloadIcs } from "./ics";
import { toTime, weekDays, type CalMode } from "./schedule";
import { WeekGrid, type Move } from "./WeekGrid";
import { addDays } from "@/lib/erp/util";
import { linkify } from "@/lib/team/core";

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const TYPES: CalType[] = [...EVENT_TYPES, ...TASK_TYPES];
const MODES: [CalMode, string][] = [["hari", "Hari"], ["minggu", "Minggu"], ["bulan", "Bulan"]];

function EventRow({ event, onOpen }: { event: EventView; onOpen: () => void }) {
  return (
    <button type="button" className={`cal-row cal-tone-${event.type}`} onClick={onOpen}>
      <span style={{ minWidth: 0, flex: 1 }}>
        <b>{event.title}</b>
        <span className="small">{whenText(event)}{event.location ? ` · ${event.location}` : ""}</span>
        <span className="cal-tags">
          <span className="cal-tag">{TYPE_LABEL[event.type]}</span>
          {event.task || event.dueUrl !== undefined
            ? <span className="small">{event.task ? `PJ ${event.task.pj || "-"}` : "Belum ada penanggung jawab"}{event.task?.late && <b className="text-bahaya"> · TERLAMBAT</b>}</span>
            : <>{event.isMine && <span className="cal-tag mine">Anda diundang</span>}<span className="small">{event.participants.length} peserta</span></>}
        </span>
      </span>
    </button>
  );
}

function Detail({ event, canManage, canDelete, onClose }: { event: EventView; canManage: boolean; canDelete: boolean; onClose: () => void }) {
  const groups = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const p of event.participants) map.set(p.role, [...(map.get(p.role) ?? []), p.name]);
    return [...map.entries()];
  }, [event.participants]);
  const task = event.task;
  const due = event.dueUrl !== undefined;
  return (
    <section className={`admin-card cal-detail cal-tone-${event.type}`} role="dialog" aria-label="Detail acara">
      <div className="card-head">
        <span className="cal-tag">{TYPE_LABEL[event.type]}{event.seriesId ? " · berulang" : ""}</span>
        <button type="button" className="link-btn" style={{ color: "var(--redup)" }} onClick={onClose}>Tutup</button>
      </div>
      <h2>{event.title}</h2>
      <p className="muted">{whenText(event)}</p>
      <dl>
        {event.location && <div><dt>{task || due ? "Form" : "Tempat"}</dt><dd>{event.location}</dd></div>}
        {event.description && <div><dt>{task || due ? "Keterangan" : "Agenda"}</dt><dd style={{ whiteSpace: "pre-wrap" }}>{linkify(task ? event.description.replace(/^Penanggung jawab:.*\n?/, "") : event.description).map((p, i) => (p.internal ? <Link key={i} href={p.href!}>Buka halaman terkait</Link> : p.href ? <a key={i} href={p.href} target="_blank" rel="noreferrer">{p.text}</a> : p.text))}</dd></div>}
        {task && <div><dt>Penanggung jawab</dt><dd>{task.pj || "-"}{task.open ? task.late && <b className="text-bahaya"> · TERLAMBAT</b> : <b className="text-sukses"> · sudah selesai</b>}</dd></div>}
        {!task && !due && <div>
          <dt>Peserta ({event.participants.length}){event.isMine ? " · Anda diundang" : ""}</dt>
          <dd>{groups.length ? groups.map(([role, names]) => <div key={role} className="small"><b>{role}:</b> {names.join(", ")}</div>) : <span className="muted">Belum ada peserta</span>}</dd>
        </div>}
        {!due && <div><dt>Pengingat</dt><dd>{event.reminderMinutes.length ? event.reminderMinutes.map(reminderText).join(", ") : "Tanpa pengingat"}</dd></div>}
      </dl>
      <p className="small muted">{due ? "Jatuh tempo dari form F-IB-06." : `Dibuat oleh ${event.createdByName ?? "-"}`}</p>
      <div className="cal-actions">
        {event.dueUrl && <Link className="btn btn-primary btn-sm" href={event.dueUrl}>Tunjuk penanggung jawab</Link>}
        {task?.canDone && <QcActionButton className="btn btn-primary btn-sm" label="✓ Selesai" confirmText={task.service ? `Tandai selesai hari ini: ${event.title}?\nTercatat di form F-IB-06.` : `Tandai selesai: ${event.title}?`} action={setIsoTaskDone.bind(null, task.id, true)} />}
        {task?.canEdit && <Link className="btn btn-blue btn-sm" href={taskEditUrl(task.id)}>Ubah / ganti orang</Link>}
        {!due && <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadIcs(event)}>Simpan ke kalender HP (.ics)</button>}
        {task?.canDelete && <ConfirmAction action={deleteIsoTask.bind(null, task.id)} label="Hapus" confirmText={`Hapus "${event.title}" dari kalender dan daftar pekerjaan?`} />}
        {canManage && !task && !due && <Link className="btn btn-ghost btn-sm" href={`/operasional/kalender/${event.id}/ubah`}>Ubah / atur orang</Link>}
        {canDelete && hasResult(event.type) && <Link className="btn btn-ghost btn-sm" href={`/operasional/kalender/hasil/${event.id}`}>Isi hasil</Link>}
        {canDelete && !task && !due && <ConfirmAction action={() => deleteEvent(event.id, false)} label={event.seriesId ? "Hapus tanggal ini" : "Hapus"} confirmText={`Hapus "${event.title}"?`} />}
        {canDelete && event.seriesId && <ConfirmAction action={() => deleteEvent(event.id, true)} label="Hapus seluruh seri" confirmText={`Hapus SEMUA jadwal berulang "${event.title}"?`} />}
      </div>
    </section>
  );
}

const href = (mode: CalMode, day: string) => `/operasional/kalender?tampilan=${mode}&bulan=${day.slice(0, 7)}&tanggal=${day}`;
const shiftDay = (mode: CalMode, day: string, by: number) => (mode === "bulan" ? `${shiftMonth(day.slice(0, 7), by)}-01` : addDays(day, by * (mode === "minggu" ? 7 : 1)));

function rangeTitle(mode: CalMode, day: string) {
  if (mode === "hari") return longDay(day);
  if (mode === "bulan") return monthLabel(day.slice(0, 7));
  const w = weekDays(day);
  const a = monthLabel(w[0].slice(0, 7));
  const b = monthLabel(w[6].slice(0, 7));
  return a === b ? a : `${a.slice(0, 3)}${a.slice(-5) === b.slice(-5) ? "" : a.slice(-5)} – ${b.slice(0, 3)}${b.slice(-5)}`;
}

/**
 * Kalender bergaya jadwal: Hari / Minggu (kolom jam) dan Bulan (6x7), dengan bulan mini, saringan, dan agenda di samping.
 * Pindah tanggal lewat tautan (server); di layar sempit tampilan Minggu hanya menampilkan hari terpilih (lihat kalender.css).
 */
export function CalendarView({ mode, today, events, canManage, canTask, canDelete, initialDay, initialEvent }: { mode: CalMode; today: string; events: EventView[]; canManage: boolean; /** Boleh membuat pekerjaan & jadwal mesin. */ canTask: boolean; /** Hapus acara & isi hasil rapat (kantor). */ canDelete: boolean; initialDay: string; initialEvent: string | null }) {
  const router = useRouter();
  const [selected, setSelected] = useState(initialDay);
  const [hidden, setHidden] = useState<CalType[]>([]);
  const [mine, setMine] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(initialEvent);
  const [move, setMove] = useState<Move | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const gridMonth = initialDay.slice(0, 7);

  const visible = useMemo(() => events.filter((e) => !hidden.includes(e.type) && (!mine || e.isMine)), [events, hidden, mine]);
  const days = useMemo(() => monthGrid(gridMonth), [gridMonth]);
  const byDay = useMemo(() => new Map(days.map((day) => [day, visible.filter((e) => occursOn(e, day))])), [days, visible]);
  const agenda = useMemo(() => {
    const nowMs = Date.now();
    return visible.filter((e) => new Date(e.endAt ?? e.startAt).getTime() >= nowMs).slice(0, 6);
  }, [visible]);
  const detail = detailId ? events.find((e) => e.id === detailId) ?? null : null;

  useEffect(() => {
    if (!detail) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setDetailId(null); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [detail]);

  const selectedEvents = byDay.get(selected) ?? visible.filter((e) => occursOn(e, selected));
  const create = ({ day, start, end }: { day: string; start: number; end: number }) => router.push(`/operasional/kalender/baru?tanggal=${day}&jam=${toTime(start)}&selesai=${toTime(Math.min(end, 1439))}`);
  const saveMove = (next: boolean) => move && startSaving(async () => {
    const r = await moveEvent(move.event.id, move.day, toTime(move.start), move.resize ? toTime(move.end) : null, next);
    if (r?.error) { setError(r.error); return; }
    // Satu transisi: blok baru dilepas bersamaan dengan data baru, jadi tidak sempat melompat ke jam lama.
    startSaving(() => { setMove(null); router.refresh(); });
  });

  return (
    <div className="cs">
      {detail && (
        <div className="cal-pop" onClick={(e) => { if (e.target === e.currentTarget) setDetailId(null); }}>
          <Detail event={detail} canManage={canManage} canDelete={canDelete} onClose={() => setDetailId(null)} />
        </div>
      )}
      <aside className="cs-side">
        {canManage && <Link href={`/operasional/kalender/baru?tanggal=${selected}`} className="btn btn-primary">+ Buat acara</Link>}
        {canTask && <Link href={`/operasional/kalender/pekerjaan?tanggal=${selected}`} className={`btn ${canManage ? "btn-ghost" : "btn-primary"}`}>+ Maintenance / pekerjaan</Link>}
        <section className="cs-mini" aria-label="Pilih tanggal">
          <div className="cs-mini-head">
            <b>{monthLabel(gridMonth)}</b>
            <Link href={href(mode, `${shiftMonth(gridMonth, -1)}-01`)} aria-label="Bulan sebelumnya" scroll={false}>&lsaquo;</Link>
            <Link href={href(mode, `${shiftMonth(gridMonth, 1)}-01`)} aria-label="Bulan berikutnya" scroll={false}>&rsaquo;</Link>
          </div>
          <div className="cs-mini-grid">
            {WEEKDAYS.map((d) => <span key={d}>{d[0]}</span>)}
            {days.map((d) => <Link key={d} href={href(mode, d)} scroll={false} aria-label={longDay(d)} aria-current={d === selected ? "date" : undefined} className={`${d.slice(0, 7) !== gridMonth ? "out" : ""}${d === today ? " today" : ""}${byDay.get(d)?.length ? " has" : ""}`}>{Number(d.slice(8))}</Link>)}
          </div>
        </section>
        <section className="cs-cals" aria-label="Saring acara">
          <h2>Kalender</h2>
          {TYPES.map((t) => <label key={t} className={`cal-tone-${t}`}><input type="checkbox" checked={!hidden.includes(t)} onChange={() => setHidden((h) => (h.includes(t) ? h.filter((x) => x !== t) : [...h, t]))} />{TYPE_LABEL[t]}</label>)}
          <label><input type="checkbox" checked={mine} onChange={() => setMine(!mine)} />Hanya untuk saya</label>
        </section>
        <section className="cs-next">
          <h2>Akan datang</h2>
          <div className="cal-list">
            {agenda.length ? agenda.map((e) => <EventRow key={e.id} event={e} onOpen={() => setDetailId(e.id)} />) : <p className="cs-empty">Belum ada jadwal 60 hari ke depan.</p>}
          </div>
        </section>
      </aside>

      <div className="admin-card cs-main">
        <div className="cal-bar">
          <div className="cs-nav">
            <Link href={href(mode, today)} scroll={false}>Hari ini</Link>
            <Link href={href(mode, shiftDay(mode, initialDay, -1))} aria-label="Sebelumnya" scroll={false}>&lsaquo;</Link>
            <Link href={href(mode, shiftDay(mode, initialDay, 1))} aria-label="Berikutnya" scroll={false}>&rsaquo;</Link>
            <h2>{rangeTitle(mode, mode === "hari" ? initialDay : mode === "minggu" ? initialDay : `${gridMonth}-01`)}</h2>
          </div>
          <nav className="seg" aria-label="Rentang tampilan">
            {MODES.map(([m, label]) => <Link key={m} href={href(m, selected)} scroll={false} aria-current={m === mode ? "page" : undefined}>{label}</Link>)}
          </nav>
        </div>

        {(move || error) && (
          <div className="cs-confirm" role="alert">
            {move && <span>{move.resize ? "Ubah jam" : "Pindahkan"} <b>{move.event.title}</b> {move.resize ? "menjadi" : "ke"} <b>{longDay(move.day)}, {toTime(move.start)}{move.event.endAt || move.resize ? `–${toTime(move.end % 1440)}` : ""}</b>?{move.resize ? "" : " Pengingat peserta ikut menyesuaikan."}{move.event.seriesId ? " Ini acara berulang: ubah hanya tanggal ini, atau semua berikutnya juga?" : ""}</span>}
            {error && <span className="text-bahaya">{error}</span>}
            <span className="cs-confirm-act">
              {move && <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={() => saveMove(false)}>{saving ? "Menyimpan…" : move.event.seriesId ? "Hanya ini" : move.resize ? "Simpan" : "Pindahkan"}</button>}
              {move?.event.seriesId && <button type="button" className="btn btn-blue btn-sm" disabled={saving} onClick={() => saveMove(true)}>Semua berikutnya</button>}
              <button type="button" className="btn btn-ghost btn-sm" disabled={saving} onClick={() => { setMove(null); setError(null); }}>Batal</button>
            </span>
          </div>
        )}

        {mode !== "bulan" ? (
          <>
            <div className={`cw-wrap cw-${mode}`}>
              <WeekGrid days={weekDays(initialDay)} selected={selected} today={today} events={visible} canEdit={canManage} pending={move} onSelect={setSelected} onOpen={setDetailId} onCreate={create} onMove={(m) => { setError(null); setMove(m); }} />
            </div>
            {canManage && <p className="small muted cs-hint">Klik jam yang kosong untuk membuat acara.<span className="cs-hint-mouse"> Dengan mouse, tarik acara untuk memindah jadwalnya, atau tarik tepi bawahnya untuk mengubah jam selesai.</span></p>}
          </>
        ) : (
          <>
            <div className="cs-grid" aria-label={`Kalender ${monthLabel(gridMonth)}`}>
              {WEEKDAYS.map((d) => <div key={d} className="cal-wd">{d}</div>)}
              {days.map((day) => {
                const list = byDay.get(day) ?? [];
                return (
                  <button key={day} type="button" aria-label={`${longDay(day)}, ${list.length} acara`} className={`cs-day${day.slice(0, 7) !== gridMonth ? " out" : ""}${day === selected ? " sel" : ""}${day === today ? " today" : ""}`} onClick={() => setSelected(day)}>
                    <span className="n">{Number(day.slice(8))}</span>
                    <span className="cal-dots">{list.slice(0, 4).map((e) => <i key={e.id} className={`cal-tone-${e.type}`} />)}</span>
                    <span className="cal-chips">
                      {list.slice(0, 3).map((e) => (
                        <span key={e.id} className={`cal-chip cal-tone-${e.type}`}>{wibKey(e.startAt) === day ? `${wibTime(e.startAt)} ` : "↳ "}{e.title}</span>
                      ))}
                      {list.length > 3 && <span className="cal-more">+{list.length - 3} lagi</span>}
                    </span>
                  </button>
                );
              })}
            </div>
            <div style={{ marginTop: 16 }}>
              <div className="card-head">
                <h2>{longDay(selected)}</h2>
                {canManage && <Link href={`/operasional/kalender/baru?tanggal=${selected}`} className="btn btn-primary btn-sm">+ Tambah di tanggal ini</Link>}
                {!canManage && canTask && <Link href={`/operasional/kalender/pekerjaan?tanggal=${selected}`} className="btn btn-primary btn-sm">+ Tambah di tanggal ini</Link>}
              </div>
              <div className="cal-list">
                {selectedEvents.length ? selectedEvents.map((e) => <EventRow key={e.id} event={e} onOpen={() => setDetailId(e.id)} />) : <p className="cs-empty">Tidak ada acara.</p>}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
