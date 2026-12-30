"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { occursOn, wibKey, wibTime, type EventView } from "./common";
import { DAY_MIN, isMultiDay, layoutDay, resizeEnd, snap, toMin, toTime, type Block } from "./schedule";

const HOUR = 48; // px per jam (sama dengan --h di kalender.css)
const PX = HOUR / 60;
const WD = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

type Range = { day: string; start: number; end: number };
type Drag = Range & { event: EventView | null; grab: number; x: number; y: number; moved: boolean; resize?: boolean };
/** resize = hanya jam selesainya yang berubah. */
export type Move = Range & { event: EventView; resize?: boolean };

/** Kolom jam per hari. Mouse: tarik di tempat kosong = buat acara, tarik acara = pindah jadwal, tarik tepi bawah = ubah jam selesai. Sentuh: ketuk saja, supaya layar tetap bisa digeser. */
export function WeekGrid({ days, selected, today, events, canEdit, pending, onSelect, onOpen, onCreate, onMove }: {
  days: string[]; selected: string; today: string; events: EventView[]; canEdit: boolean; pending: Move | null;
  onSelect: (day: string) => void; onOpen: (id: string) => void; onCreate: (r: Range) => void; onMove: (m: Move) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const cols = useRef(new Map<string, HTMLDivElement>());
  const dragRef = useRef<Drag | null>(null);
  const mouse = useRef(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [nowMin, setNowMin] = useState<number | null>(null);

  // Garis "sekarang" hanya di klien (jam server & HP bisa beda saat render pertama).
  useEffect(() => {
    const tick = () => { const t = wibTime(new Date()); setNowMin(Number(t.slice(0, 2)) * 60 + Number(t.slice(3))); };
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);

  const byDay = useMemo(() => new Map(days.map((d) => [d, layoutDay(events, d)])), [days, events]);
  const long = useMemo(() => events.filter((e) => isMultiDay(e) && days.some((d) => occursOn(e, d))), [days, events]);
  const longRows = Math.max(0, ...days.map((d) => long.filter((e) => occursOn(e, d)).length));

  // Buka di jam kerja (06.00), atau lebih awal bila ada acara subuh.
  useEffect(() => {
    const first = Math.min(6 * 60, ...[...byDay.values()].flat().map((b) => b.start));
    const id = requestAnimationFrame(() => { if (scroller.current) scroller.current.scrollTop = Math.max(0, first * PX - 8); });
    return () => cancelAnimationFrame(id);
    // hanya saat pertama tampil
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dayAt = (x: number, fallback: string) => {
    for (const [day, el] of cols.current) { const r = el.getBoundingClientRect(); if (r.width && x >= r.left && x < r.right) return day; }
    return fallback;
  };
  const minAt = (day: string, y: number) => { const r = cols.current.get(day)?.getBoundingClientRect(); return r ? Math.min(DAY_MIN, Math.max(0, (y - r.top) / PX)) : 0; };
  const put = (d: Drag | null) => { dragRef.current = d; setDrag(d); };

  function down(e: RPointerEvent<HTMLElement>, day: string, block: Block<EventView> | null) {
    mouse.current = e.pointerType === "mouse";
    if (!mouse.current || e.button !== 0 || !canEdit) return;
    e.stopPropagation();
    const at = minAt(day, e.clientY);
    const start = Math.floor(at / 30) * 30;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    put(block
      ? { event: block.event, day, start: block.start, end: block.end, grab: at - block.start, x: e.clientX, y: e.clientY, moved: false }
      : { event: null, day, start: Math.min(start, DAY_MIN - 60), end: Math.min(start + 60, DAY_MIN), grab: 0, x: e.clientX, y: e.clientY, moved: false });
  }
  function downEdge(e: RPointerEvent<HTMLElement>, day: string, block: Block<EventView>) {
    if (e.pointerType !== "mouse" || e.button !== 0) return; // sentuh: diteruskan sebagai ketukan biasa
    mouse.current = true;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    put({ event: block.event, day, start: toMin(wibTime(block.event.startAt)), end: block.end, grab: 0, x: e.clientX, y: e.clientY, moved: false, resize: true });
  }
  function move(e: RPointerEvent<HTMLElement>) {
    const d = dragRef.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    if (d.resize) put({ ...d, end: resizeEnd(d.start, minAt(d.day, e.clientY)), moved: true });
    else if (d.event) {
      const day = dayAt(e.clientX, d.day);
      const len = d.end - d.start;
      const start = Math.min(DAY_MIN - len, Math.max(0, snap(minAt(day, e.clientY) - d.grab)));
      put({ ...d, day, start, end: start + len, moved: true });
    } else {
      const end = Math.min(DAY_MIN, Math.max(d.start + 15, snap(minAt(d.day, e.clientY))));
      put({ ...d, end, moved: true });
    }
  }
  function up() {
    const d = dragRef.current;
    if (!d) return;
    put(null);
    if (!d.event) onCreate({ day: d.day, start: d.start, end: d.end });
    else if (!d.moved) onOpen(d.event.id);
    else if (d.resize) {
      const old = d.event.endAt ? wibTime(d.event.endAt) : null;
      if (toTime(d.end) !== old) onMove({ event: d.event, day: d.day, start: d.start, end: d.end, resize: true });
    } else if (d.day !== wibKey(d.event.startAt) || toTime(d.start) !== wibTime(d.event.startAt)) onMove({ event: d.event, day: d.day, start: d.start, end: d.end });
  }
  const handlers = { onPointerMove: move, onPointerUp: up, onPointerCancel: () => put(null) };

  const ghost: (Range & { event: EventView | null }) | null = drag && (drag.moved || !drag.event) ? drag : pending;
  const movingId = ghost?.event?.id;

  return (
    <div className="cw" ref={scroller}>
      <div className="cw-head">
        <div className="cw-gutter" aria-hidden="true">WIB</div>
        {days.map((d) => (
          <button key={d} type="button" className={`cw-hd${d === today ? " today" : ""}${d === selected ? " sel" : ""}${byDay.get(d)?.length || long.some((e) => occursOn(e, d)) ? " has" : ""}`} aria-pressed={d === selected} onClick={() => onSelect(d)}>
            <span>{WD[new Date(`${d}T00:00:00Z`).getUTCDay()]}</span><b>{Number(d.slice(8))}</b>
          </button>
        ))}
        {longRows > 0 && <>
          <div className="cw-gutter small" aria-hidden="true">Berhari</div>
          {days.map((d) => (
            <div key={d} className={`cw-long${d === selected ? " sel" : ""}`}>
              {long.filter((e) => occursOn(e, d)).map((e) => <button key={e.id} type="button" className={`cw-longev cal-tone-${e.type}`} onClick={() => onOpen(e.id)}>{wibKey(e.startAt) === d ? "" : "↳ "}{e.title}</button>)}
            </div>
          ))}
        </>}
      </div>
      <div className="cw-body">
        <div className="cw-hours" aria-hidden="true">{Array.from({ length: 23 }, (_, i) => <span key={i} style={{ top: (i + 1) * HOUR }}>{toTime((i + 1) * 60)}</span>)}</div>
        {days.map((d) => (
          <div
            key={d}
            ref={(el) => { if (el) cols.current.set(d, el); else cols.current.delete(d); }}
            className={`cw-col${d === today ? " today" : ""}${d === selected ? " sel" : ""}${canEdit ? " can" : ""}`}
            onPointerDown={(e) => down(e, d, null)}
            {...handlers}
            onClick={(e) => {
              if (mouse.current || !canEdit) return;
              const start = Math.min(DAY_MIN - 60, Math.floor(minAt(d, e.clientY) / 30) * 30);
              onCreate({ day: d, start, end: start + 60 });
            }}
          >
            {(byDay.get(d) ?? []).map((b) => {
              const can = canEdit && b.event.dueUrl === undefined; // jatuh tempo F-IB-06 bukan acara: hanya dibuka
              return (
              <button
                key={b.event.id}
                type="button"
                className={`cw-ev cal-tone-${b.event.type}${b.event.isMine ? " mine" : ""}${b.event.id === movingId ? " moving" : ""}${can ? " can" : ""}`}
                style={{ top: b.start * PX, height: (b.end - b.start) * PX - 2, left: `${(b.col / b.cols) * 100}%`, width: `calc(${100 / b.cols}% - 3px)` }}
                title={`${wibTime(b.event.startAt)}${b.event.endAt ? `–${wibTime(b.event.endAt)}` : ""} ${b.event.title}`}
                onPointerDown={(e) => { if (can) down(e, d, b); else e.stopPropagation(); }}
                {...handlers}
                // Mouse yang boleh memindah: dibuka lewat pointerup. Sentuh, keyboard (detail 0), dan akun lihat saja: lewat klik.
                onClick={(e) => { e.stopPropagation(); if (!can || !mouse.current || e.detail === 0) onOpen(b.event.id); }}
              >
                <b>{b.event.title}</b>
                <span>{wibTime(b.event.startAt)}{b.event.endAt ? `–${wibTime(b.event.endAt)}` : ""}{b.event.location ? ` · ${b.event.location}` : ""}</span>
                {can && toMin(wibTime(b.event.startAt)) <= DAY_MIN - 30 && <i className="cw-edge" onPointerDown={(e) => downEdge(e, d, b)} />}
              </button>
              );
            })}
            {ghost?.day === d && (
              <div className={`cw-ghost${ghost.event ? ` cal-tone-${ghost.event.type}` : ""}`} style={{ top: ghost.start * PX, height: (ghost.end - ghost.start) * PX - 2 }}>
                <b>{ghost.event?.title ?? "Acara baru"}</b><span>{toTime(ghost.start)}–{toTime(ghost.end % DAY_MIN)}</span>
              </div>
            )}
            {d === today && nowMin !== null && <i className="cw-now" style={{ top: nowMin * PX }} />}
          </div>
        ))}
      </div>
    </div>
  );
}
