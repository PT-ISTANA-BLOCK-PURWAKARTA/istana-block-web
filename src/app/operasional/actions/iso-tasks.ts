"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb, getEnv, schema } from "@/db";
import type { IsoValues } from "@/db/erp";
import { requirePermWrite, type CurrentUser } from "@/lib/auth";
import { guard, insertMany, requireDate, runBatch, UserError, type DB } from "@/lib/erp/server";
import { logActivity } from "@/lib/ops/activity";
import { calendarPeople } from "@/lib/ops/calendar";
import { canDeleteAny, canInputForm, todayWib } from "@/lib/ops/iso-core";
import { pushToUsers } from "@/lib/ops/push";
import { FORM_BY_CODE, type IsoCode } from "@/lib/ops/shared/isoForms";
import { dmy } from "@/lib/ops/shared/isoTasks";

const { isoRecords: ir, calendarEvents: ce, calendarParticipants: cp, calendarReminders: cr } = schema;
const BASE = "/operasional/rekap-iso";
const DONE = "✓ ";
/** Pengingat kalender: sehari sebelumnya dan pagi hari H. */
const REMIND = [1440, 0];

const formUrl = (code: string) => `${BASE}?tab=form&form=${code}`;
const startOf = (day: string) => new Date(`${day}T08:00:00+07:00`);
const reminders = (eventId: string, startAt: Date) =>
  REMIND.map((minutesBefore) => ({ eventId, minutesBefore, remindAt: new Date(startAt.getTime() - minutesBefore * 60_000) })).filter((r) => r.remindAt.getTime() > Date.now());
const canManage = (me: CurrentUser, code: string) => canDeleteAny(me.roles) || canInputForm(me.roles, FORM_BY_CODE[code as IsoCode]);

async function taskOf(db: DB, id: string) {
  const [row] = await db.select().from(ir).where(and(eq(ir.id, id), eq(ir.kind, "task"))).limit(1);
  if (!row) throw new UserError("Pekerjaan tidak ditemukan. Muat ulang halaman.");
  return row;
}
const eventOf = async (db: DB, data: IsoValues) => (data.eventId ? await db.query.calendarEvents.findFirst({ where: eq(ce.id, String(data.eventId)) }) : undefined);

/** Simpan pekerjaan (baru/ubah) beserta acara kalendernya, lalu kabari penanggung jawab baru. */
export async function saveIsoTask(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requirePermWrite("iso");
  const back = String(form.get("back") ?? "");
  const res = await guard(async () => {
    const db = await getDb();
    const id = String(form.get("id") ?? "");
    const old = id ? await taskOf(db, id) : undefined;
    const code = old?.formCode ?? String(form.get("code") ?? "");
    const def = FORM_BY_CODE[code as IsoCode];
    if (!def) throw new UserError("Form tidak dikenal.");
    if (!canManage(me, code)) throw new UserError("Akun Anda tidak bisa mengatur pekerjaan form ini.");
    const judul = String(form.get("judul") ?? "").trim();
    if (judul.length < 3 || judul.length > 120) throw new UserError("Tulis pekerjaannya, 3 sampai 120 huruf.");
    const catatan = String(form.get("catatan") ?? "").trim().slice(0, 500);
    const target = requireDate(form.get("target"), "Target tanggal");
    if (!old && target < todayWib()) throw new UserError("Target tidak boleh sebelum hari ini.");
    const pic = (await calendarPeople(db)).find((p) => p.id === Number(form.get("pj")));
    if (!pic) throw new UserError("Pilih penanggung jawab.");

    const event = old ? await eventOf(db, old.data) : undefined;
    const eventId = event?.id ?? crypto.randomUUID();
    const closed = old?.data.status === "Closed";
    const startAt = startOf(target);
    const values = {
      title: `${closed ? DONE : ""}${judul}`, startAt, endAt: new Date(startAt.getTime() + 3600_000), location: `${def.code} ${def.short}`,
      description: [`Penanggung jawab: ${pic.name}`, catatan, `https://istanablock.com${formUrl(code)}`].filter(Boolean).join("\n"), reminderMinutes: REMIND,
    };
    const data: IsoValues = { judul, pjId: pic.id, pj: pic.name, catatan: catatan || null, status: closed ? "Closed" : "Open", selesai: old?.data.selesai ?? null, eventId };
    await runBatch(db, [
      event ? db.update(ce).set({ ...values, updatedAt: new Date() }).where(eq(ce.id, eventId)) : db.insert(ce).values({ id: eventId, type: "lainnya", ...values, createdBy: me.id }),
      db.delete(cp).where(eq(cp.eventId, eventId)),
      db.insert(cp).values({ eventId, userId: pic.id }),
      db.delete(cr).where(and(eq(cr.eventId, eventId), isNull(cr.sentAt))),
      ...insertMany(db, cr, closed ? [] : reminders(eventId, startAt)),
      old
        ? db.update(ir).set({ data, recordDate: target, updatedByName: me.name, updatedAt: new Date() }).where(eq(ir.id, old.id))
        : db.insert(ir).values({ formCode: code, kind: "task", recordDate: target, data, createdBy: me.id, createdByName: me.name }),
    ]);
    return { code, judul, target, pic, notify: !closed && pic.id !== me.id && Number(old?.data.pjId) !== pic.id };
  });
  if ("error" in res) return res;
  await logActivity(me, { action: "iso.pekerjaan", label: "Menyimpan pekerjaan Form ISO", summary: `${res.code} · ${res.judul} · ${res.pic.name}`.slice(0, 160) });
  if (res.notify) {
    // Pekerjaan sudah tersimpan; gagal mengirim notifikasi tidak boleh terlihat sebagai gagal simpan.
    try {
      await pushToUsers(await getDb(), await getEnv(), [res.pic.id], { title: `${me.name} menugaskan Anda`, body: `${res.judul} (${res.code}), target ${dmy(res.target)}`, url: formUrl(res.code), tag: `iso-task-${res.code}` });
    } catch (e) { console.error("notifikasi pekerjaan gagal", e); }
  }
  const safe = back.startsWith(`${BASE}?`) && !back.includes("\\") ? back : formUrl(res.code);
  redirect(`${safe}&ok=${encodeURIComponent("~Pekerjaan tersimpan dan masuk kalender.")}`);
}

/** Tandai selesai / buka lagi. Boleh oleh pengelola form atau penanggung jawabnya sendiri. */
export async function setIsoTaskDone(id: string, done: boolean): Promise<FormState> {
  const me = await requirePermWrite("iso");
  const res = await guard(async () => {
    const db = await getDb();
    const row = await taskOf(db, id);
    if (!canManage(me, row.formCode) && Number(row.data.pjId) !== me.id) throw new UserError("Hanya penanggung jawab atau pengelola form yang bisa mengubah ini.");
    const event = await eventOf(db, row.data);
    const title = event?.title.startsWith(DONE) ? event.title.slice(DONE.length) : event?.title;
    await runBatch(db, [
      db.update(ir).set({ data: { ...row.data, status: done ? "Closed" : "Open", selesai: done ? todayWib() : null }, updatedByName: me.name, updatedAt: new Date() }).where(eq(ir.id, id)),
      ...(event
        ? [
            db.update(ce).set({ title: `${done ? DONE : ""}${title}`, updatedAt: new Date() }).where(eq(ce.id, event.id)),
            db.delete(cr).where(and(eq(cr.eventId, event.id), isNull(cr.sentAt))),
            ...insertMany(db, cr, done ? [] : reminders(event.id, event.startAt)),
          ]
        : []),
    ]);
    return { judul: String(row.data.judul ?? ""), code: row.formCode };
  });
  if ("error" in res) return res;
  await logActivity(me, { action: "iso.pekerjaan", label: done ? "Menyelesaikan pekerjaan Form ISO" : "Membuka lagi pekerjaan Form ISO", summary: `${res.code} · ${res.judul}`.slice(0, 160) });
  revalidatePath(BASE);
  return { ok: done ? "Selesai." : "Dibuka lagi." };
}

/** Hapus pekerjaan beserta acara kalendernya (kantor atau pembuatnya). */
export async function deleteIsoTask(id: string): Promise<FormState> {
  const me = await requirePermWrite("iso");
  const res = await guard(async () => {
    const db = await getDb();
    const row = await taskOf(db, id);
    if (!canDeleteAny(me.roles) && row.createdBy !== me.id) throw new UserError("Hanya kantor atau pembuatnya yang bisa menghapus.");
    const eventId = String(row.data.eventId ?? "");
    await runBatch(db, [
      db.delete(ir).where(eq(ir.id, id)),
      db.delete(cr).where(eq(cr.eventId, eventId)),
      db.delete(cp).where(eq(cp.eventId, eventId)),
      db.delete(ce).where(eq(ce.id, eventId)),
    ]);
    return { judul: String(row.data.judul ?? ""), code: row.formCode };
  });
  if ("error" in res) return res;
  await logActivity(me, { action: "iso.pekerjaan", label: "Menghapus pekerjaan Form ISO", summary: `${res.code} · ${res.judul}`.slice(0, 160) });
  revalidatePath(BASE);
  return { ok: "Dihapus." };
}
