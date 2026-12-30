import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { schema } from "@/db";
import type { IsoValues } from "@/db/erp";
import { insertMany, type DB } from "@/lib/erp/server";
import { getManualRecord } from "./iso-core";
import { toTask } from "./iso-tasks";
import { FORM_BY_CODE } from "./shared/isoForms";
import { eventTypeOf, isService, nextTarget, SERVICE_FORM, serviceValues, taskTitle, type IsoTask } from "./shared/isoTasks";

const { isoRecords: ir, calendarEvents: ce, calendarParticipants: cp, calendarReminders: cr } = schema;
export const DONE = "✓ ";
/** Pengingat kalender: sehari sebelumnya dan pada jam mulainya. */
export const REMIND = [1440, 0];
type TaskRow = typeof ir.$inferSelect;
type EventRow = typeof ce.$inferSelect;

export const reminders = (eventId: string, startAt: Date) =>
  REMIND.map((minutesBefore) => ({ eventId, minutesBefore, remindAt: new Date(startAt.getTime() - minutesBefore * 60_000) })).filter((r) => r.remindAt.getTime() > Date.now());

/** Isi acara kalender sebuah pekerjaan. */
export const eventFields = (t: Pick<IsoTask, "code" | "jenis" | "judul" | "mesin" | "ulang" | "pelaksana" | "pj" | "catatan">, closed: boolean) => ({
  type: eventTypeOf(t.jenis),
  title: `${closed ? DONE : ""}${taskTitle(t)}`.slice(0, 200),
  location: `${t.code} ${FORM_BY_CODE[t.code].short}`,
  description: [`Penanggung jawab: ${t.pj}`, isService(t.jenis) ? `Pelaksana: ${t.pelaksana || "Internal"}${t.ulang ? ` · berulang tiap ${t.ulang} hari` : ""}` : "", t.catatan, `https://istanablock.com/operasional/rekap-iso?tab=form&form=${t.code}`].filter(Boolean).join("\n"),
  reminderMinutes: REMIND,
});

/** Perintah menutup satu pekerjaan; bila berulang sekaligus membuat jadwal berikutnya untuk orang yang sama. */
function closeOps(db: DB, me: { id: number; name: string }, row: TaskRow, event: EventRow | undefined, date: string, recordId: string | null) {
  const t = toTask({ id: row.id, code: row.formCode, date: row.recordDate, data: row.data, createdBy: row.createdBy, eventId: event?.id ?? null, startAt: event?.startAt ?? null }, date);
  const next = nextTarget(date, t.ulang);
  // Jam WIB jadwal dipertahankan, baik untuk jadwal berikutnya maupun bila selesai lebih awal (✓ pindah ke hari selesainya).
  const clock = event ? (event.startAt.getTime() + 7 * 3600_000) % 86_400_000 : 8 * 3600_000;
  const length = event?.endAt ? event.endAt.getTime() - event.startAt.getTime() : 3600_000;
  const slot = (day: string) => { const startAt = new Date(Date.parse(`${day}T00:00:00+07:00`) + clock); return { startAt, endAt: new Date(startAt.getTime() + length) }; };
  const ops: unknown[] = [
    db.update(ir).set({ data: { ...row.data, status: "Closed", selesai: date, ...(recordId ? { recordId } : {}) }, updatedByName: me.name, updatedAt: new Date() }).where(eq(ir.id, row.id)),
    ...(event
      ? [
          db.update(ce).set({ title: `${DONE}${event.title.startsWith(DONE) ? event.title.slice(DONE.length) : event.title}`, ...(t.target > date ? slot(date) : {}), updatedAt: new Date() }).where(eq(ce.id, event.id)),
          db.delete(cr).where(and(eq(cr.eventId, event.id), isNull(cr.sentAt))),
        ]
      : []),
  ];
  if (next) {
    const eventId = crypto.randomUUID();
    const { startAt, endAt } = slot(next);
    const data: IsoValues = { ...row.data, status: "Open", selesai: null, eventId, recordId };
    ops.push(
      db.insert(ce).values({ id: eventId, ...eventFields(t, false), startAt, endAt, createdBy: row.createdBy ?? me.id }),
      ...(t.pjId ? [db.insert(cp).values({ eventId, userId: t.pjId })] : []),
      ...insertMany(db, cr, reminders(eventId, startAt)),
      db.insert(ir).values({ formCode: row.formCode, kind: "task", recordDate: next, data, createdBy: row.createdBy ?? me.id, createdByName: row.createdByName }),
    );
  }
  return { ops, next };
}

const eventRow = async (db: DB, data: IsoValues) => (data.eventId ? await db.query.calendarEvents.findFirst({ where: eq(ce.id, String(data.eventId)) }) : undefined);

/** Selesaikan jadwal mesin: baris F-IB-06 dibuat/diperbarui (tanggal lama masuk riwayat) dan jadwal berikutnya dibuat bila berulang. */
export async function serviceDoneOps(db: DB, me: { id: number; name: string }, row: TaskRow, date: string) {
  const event = await eventRow(db, row.data);
  const t = toTask({ id: row.id, code: row.formCode, date: row.recordDate, data: row.data, createdBy: row.createdBy, eventId: event?.id ?? null, startAt: event?.startAt ?? null }, date);
  const old = t.recordId ? await getManualRecord(db, SERVICE_FORM, t.recordId) : undefined;
  const recordId = old?.id ?? crypto.randomUUID();
  const data = serviceValues(t, old?.data, date, me.name);
  const history = old?.data.terakhir && old.data.terakhir !== date
    ? [...old.history, { at: new Date().toISOString(), by: me.name, values: { terakhir: old.data.terakhir, pelaksana: old.data.pelaksana ?? null, sertifikat: old.data.sertifikat ?? null, keterangan: old.data.keterangan ?? null } }].slice(-50)
    : old?.history ?? [];
  const { ops, next } = closeOps(db, me, row, event, date, recordId);
  ops.unshift(old
    ? db.update(ir).set({ data, recordDate: date, history, updatedByName: me.name, updatedAt: new Date() }).where(eq(ir.id, old.id))
    : db.insert(ir).values({ id: recordId, formCode: SERVICE_FORM, kind: "record", recordDate: date, data, createdBy: me.id, createdByName: me.name }));
  return { ops, next };
}

/** Baris F-IB-06 diselesaikan dari Rekap ISO: pekerjaan open yang terhubung ikut ditutup supaya tidak tercatat dua kali. */
export async function closeLinkedOps(db: DB, me: { id: number; name: string }, recordId: string, date: string) {
  const rows = await db.select().from(ir).where(and(eq(ir.kind, "task"), sql`json_extract(${ir.data}, '$.recordId') = ${recordId}`, sql`coalesce(json_extract(${ir.data}, '$.status'), 'Open') <> 'Closed'`));
  const out: unknown[] = [];
  for (const row of rows) out.push(...closeOps(db, me, row, await eventRow(db, row.data), date, recordId).ops);
  return out;
}
