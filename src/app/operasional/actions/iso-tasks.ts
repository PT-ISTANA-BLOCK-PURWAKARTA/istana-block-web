"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb, getEnv, schema } from "@/db";
import type { IsoValues } from "@/db/erp";
import { requirePermWrite } from "@/lib/auth";
import { guard, insertMany, requireDate, runBatch, UserError, type DB } from "@/lib/erp/server";
import { logActivity } from "@/lib/ops/activity";
import { calendarPeople } from "@/lib/ops/calendar";
import { canDeleteAny, canManageTask, getManualRecord, todayWib } from "@/lib/ops/iso-core";
import { DONE, eventFields, reminders, serviceDoneOps } from "@/lib/ops/iso-task-write";
import { pushToUsers } from "@/lib/ops/push";
import { FORM_BY_CODE, type IsoCode } from "@/lib/ops/shared/isoForms";
import { dmy, isService, kindOf, moldTitle, SERVICE_FORM, taskTitle } from "@/lib/ops/shared/isoTasks";

const { isoRecords: ir, calendarEvents: ce, calendarParticipants: cp, calendarReminders: cr } = schema;
const BASE = "/operasional/rekap-iso";
const CAL = "/operasional/kalender";

const formUrl = (code: string) => `${BASE}?tab=form&form=${code}`;

async function taskOf(db: DB, id: string) {
  const [row] = await db.select().from(ir).where(and(eq(ir.id, id), eq(ir.kind, "task"))).limit(1);
  if (!row) throw new UserError("Pekerjaan tidak ditemukan. Muat ulang halaman.");
  return row;
}
const eventOf = async (db: DB, data: IsoValues) => (data.eventId ? await db.query.calendarEvents.findFirst({ where: eq(ce.id, String(data.eventId)) }) : undefined);
const field = (form: FormData, key: string, max: number, label: string) => {
  const v = String(form.get(key) ?? "").trim();
  if (v.length > max) throw new UserError(`${label} terlalu panjang (maks ${max} huruf).`);
  return v;
};
const clock = (form: FormData, key: string, fallback: string) => {
  const v = String(form.get(key) ?? "").trim() || fallback;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new UserError("Jam tidak valid (contoh 08:00).");
  return v;
};

/** Simpan pekerjaan atau jadwal mesin (baru/ubah) beserta acara kalendernya, lalu kabari penanggung jawab baru. */
export async function saveIsoTask(_prev: FormState, form: FormData): Promise<FormState> {
  // Pimpinan hanya lihat di form ISO, tetapi boleh menunjuk orang: haknya diperiksa canManageTask di bawah.
  const me = await requirePermWrite("iso", "kalender");
  const back = String(form.get("back") ?? "");
  const res = await guard(async () => {
    const db = await getDb();
    const id = String(form.get("id") ?? "");
    const old = id ? await taskOf(db, id) : undefined;
    const wanted = kindOf(form.get("jenis"));
    const before = kindOf(old?.data.jenis);
    // Jenis hanya bisa ditukar antar jadwal mesin (sama-sama F-IB-06).
    const jenis = !old ? wanted : isService(before) && isService(wanted) ? wanted : before;
    const service = isService(jenis);
    const code = (old?.formCode ?? (service ? SERVICE_FORM : String(form.get("code") ?? ""))) as IsoCode;
    if (!FORM_BY_CODE[code]) throw new UserError("Pilih form ISO yang terkait.");
    if (!canManageTask(me.roles, code)) throw new UserError("Akun Anda tidak bisa mengatur pekerjaan ini.");
    const closed = old?.data.status === "Closed";
    if (closed && service) throw new UserError("Jadwal ini sudah selesai dan tercatat di F-IB-06. Ubah catatannya di form itu.");

    const mesin = service ? field(form, "mesin", 60, "Nama mesin") : "";
    if (service && mesin.length < 2) throw new UserError("Tulis nama mesin atau alatnya.");
    const dari = jenis === "cetakan" ? field(form, "dari", 50, "Cetakan sekarang") : "";
    const ke = jenis === "cetakan" ? field(form, "ke", 50, "Cetakan pengganti") : "";
    if (jenis === "cetakan" && ke.length < 2) throw new UserError("Tulis cetakan penggantinya.");
    const judul = jenis === "cetakan" ? moldTitle(dari, ke) : field(form, "judul", 120, "Pekerjaan");
    if (judul.length < 3) throw new UserError("Tulis pekerjaannya, minimal 3 huruf.");
    const catatan = field(form, "catatan", 500, "Catatan");
    const ulang = service ? Number(form.get("ulang") ?? 0) : 0;
    if (!Number.isInteger(ulang) || ulang < 0 || ulang > 3650) throw new UserError("Pilihan pengulangan tidak dikenal.");
    const pelaksana = service ? (form.get("pelaksana") === "Vendor" ? "Vendor" : "Internal") : "";
    const target = requireDate(form.get("target"), "Tanggal");
    if (!old && target < todayWib()) throw new UserError("Tanggal tidak boleh sebelum hari ini.");
    const jam = clock(form, "jam", "08:00");
    const startAt = new Date(`${target}T${jam}:00+07:00`);
    const until = String(form.get("jamSelesai") ?? "").trim();
    const endAt = until ? new Date(`${target}T${clock(form, "jamSelesai", "")}:00+07:00`) : new Date(startAt.getTime() + 3600_000);
    if (endAt <= startAt) throw new UserError("Jam selesai harus setelah jam mulai.");
    const pic = (await calendarPeople(db)).find((p) => p.id === Number(form.get("pj")));
    if (!pic) throw new UserError("Pilih penanggung jawab.");

    // Dari jadwal berkala F-IB-06: baris itulah yang diperbarui saat selesai.
    let recordId = old?.data.recordId ? String(old.data.recordId) : null;
    const jadwal = String(form.get("jadwal") ?? "");
    if (!old && service && jadwal) {
      if (!(await getManualRecord(db, SERVICE_FORM, jadwal))) throw new UserError("Jadwal F-IB-06 tidak ditemukan. Muat ulang halaman.");
      const [taken] = await db.select({ id: ir.id }).from(ir).where(and(eq(ir.kind, "task"), sql`json_extract(${ir.data}, '$.recordId') = ${jadwal}`, sql`json_extract(${ir.data}, '$.status') = 'Open'`)).limit(1);
      if (taken) throw new UserError("Jadwal ini sudah ada penanggung jawabnya. Muat ulang kalender.");
      recordId = jadwal;
    }

    const event = old ? await eventOf(db, old.data) : undefined;
    const eventId = event?.id ?? crypto.randomUUID();
    const values = { ...eventFields({ code, jenis, judul, mesin, ulang, pelaksana, pj: pic.name, catatan }, closed), startAt, endAt };
    const data: IsoValues = {
      judul, jenis, mesin: mesin || null, dari: dari || null, ke: ke || null, ulang, pelaksana: pelaksana || null, recordId,
      pjId: pic.id, pj: pic.name, catatan: catatan || null, status: closed ? "Closed" : "Open", selesai: old?.data.selesai ?? null, eventId,
    };
    await runBatch(db, [
      event ? db.update(ce).set({ ...values, updatedAt: new Date() }).where(eq(ce.id, eventId)) : db.insert(ce).values({ id: eventId, ...values, createdBy: me.id }),
      db.delete(cp).where(eq(cp.eventId, eventId)),
      db.insert(cp).values({ eventId, userId: pic.id }),
      db.delete(cr).where(and(eq(cr.eventId, eventId), isNull(cr.sentAt))),
      ...insertMany(db, cr, closed ? [] : reminders(eventId, startAt)),
      old
        ? db.update(ir).set({ data, recordDate: target, updatedByName: me.name, updatedAt: new Date() }).where(eq(ir.id, old.id))
        : db.insert(ir).values({ formCode: code, kind: "task", recordDate: target, data, createdBy: me.id, createdByName: me.name }),
    ]);
    return { code, eventId, judul: taskTitle({ judul, mesin }), target, jam, pic, notify: !closed && pic.id !== me.id && Number(old?.data.pjId) !== pic.id };
  });
  if ("error" in res) return res;
  await logActivity(me, { action: "iso.pekerjaan", label: "Menyimpan pekerjaan & jadwal mesin", summary: `${res.code} · ${res.judul} · ${res.pic.name}`.slice(0, 160) });
  const calUrl = `${CAL}?bulan=${res.target.slice(0, 7)}&tanggal=${res.target}&acara=${res.eventId}`;
  if (res.notify) {
    // Pekerjaan sudah tersimpan; gagal mengirim notifikasi tidak boleh terlihat sebagai gagal simpan.
    try {
      await pushToUsers(await getDb(), await getEnv(), [res.pic.id], { title: `${me.name} menugaskan Anda`, body: `${res.judul}, ${dmy(res.target)} jam ${res.jam}`, url: calUrl, tag: `iso-task-${res.eventId}` });
    } catch (e) { console.error("notifikasi pekerjaan gagal", e); }
  }
  const safe = back.startsWith(`${BASE}?`) && !back.includes("\\") ? back : calUrl;
  redirect(`${safe}&ok=${encodeURIComponent("~Tersimpan dan masuk kalender penanggung jawab.")}`);
}

/** Tandai selesai / buka lagi. Boleh oleh pengatur pekerjaan atau penanggung jawabnya sendiri. Jadwal mesin sekaligus dicatat di F-IB-06. */
export async function setIsoTaskDone(id: string, done: boolean): Promise<FormState> {
  const me = await requirePermWrite("iso", "kalender");
  const res = await guard(async () => {
    const db = await getDb();
    const row = await taskOf(db, id);
    if (!canManageTask(me.roles, row.formCode as IsoCode) && Number(row.data.pjId) !== me.id) throw new UserError("Hanya penanggung jawab atau pengatur pekerjaan yang bisa mengubah ini.");
    const out = { judul: taskTitle({ judul: String(row.data.judul ?? ""), mesin: String(row.data.mesin ?? "") }), code: row.formCode, next: null as string | null, service: isService(kindOf(row.data.jenis)) };
    if (out.service) {
      if (!done) throw new UserError("Jadwal mesin yang selesai sudah tercatat di F-IB-06 dan tidak bisa dibuka lagi. Buat jadwal baru.");
      if (row.data.status === "Closed") throw new UserError("Jadwal ini sudah ditandai selesai. Muat ulang halaman.");
      const { ops, next } = await serviceDoneOps(db, me, row, todayWib());
      await runBatch(db, ops);
      return { ...out, next };
    }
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
    return out;
  });
  if ("error" in res) return res;
  await logActivity(me, { action: "iso.pekerjaan", label: done ? "Menyelesaikan pekerjaan" : "Membuka lagi pekerjaan", summary: `${res.code} · ${res.judul}`.slice(0, 160) });
  revalidatePath(BASE);
  revalidatePath(CAL);
  return { ok: !done ? "Dibuka lagi." : !res.service ? "Selesai." : `Selesai, tercatat di F-IB-06.${res.next ? ` Berikutnya ${dmy(res.next)}.` : ""}` };
}

/** Hapus pekerjaan beserta acara kalendernya (kantor atau pembuatnya). Catatan F-IB-06 yang sudah ada tidak ikut terhapus. */
export async function deleteIsoTask(id: string): Promise<FormState> {
  const me = await requirePermWrite("iso", "kalender");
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
  await logActivity(me, { action: "iso.pekerjaan", label: "Menghapus pekerjaan", summary: `${res.code} · ${res.judul}`.slice(0, 160) });
  revalidatePath(BASE);
  revalidatePath(CAL);
  return { ok: "Dihapus." };
}
