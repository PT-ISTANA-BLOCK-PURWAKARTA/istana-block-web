// Pekerjaan open Form ISO & jadwal mesin (permintaan pemilik 28/12 dan 30/12): punya penanggung jawab & target, terhubung ke satu acara kalender.
// Disimpan di iso_records kind "task" (bukan rekaman mutu: tidak ikut rekap, hitungan, maupun Excel). Dipakai cron juga: impor relatif.
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import * as schema from "../../db/schema";
import type { OpsDb } from "./push";
import { computeIsoValues, FORM_BY_CODE, isDay, type IsoCode, type IsoValues } from "./shared/isoForms";
import { kindOf, SERVICE_FORM, taskLate, type IsoTask } from "./shared/isoTasks";
import { wibDate } from "./shared/period";

const ir = schema.isoRecords;
const ce = schema.calendarEvents;
const text = (v: IsoValues[string] | undefined) => (v === null || v === undefined ? "" : String(v));

type Row = { id: string; code: string; date: string; data: IsoValues; createdBy: number | null; eventId: string | null; startAt: Date | null };
export function toTask(r: Row, today: string): IsoTask {
  const s = (k: string) => text(r.data[k]);
  const open = s("status") !== "Closed";
  const target = r.startAt ? wibDate(r.startAt) : r.date;
  return {
    id: r.id, code: r.code as IsoCode, judul: s("judul"), pjId: Number(r.data.pjId) || 0, pj: s("pj"), catatan: s("catatan"), target, open, selesai: s("selesai"), late: taskLate(open, target, today), eventId: r.eventId, createdBy: r.createdBy,
    jenis: kindOf(r.data.jenis), mesin: s("mesin"), dari: s("dari"), ke: s("ke"), ulang: Number(r.data.ulang) || 0, pelaksana: s("pelaksana"), recordId: s("recordId"),
  };
}

/** Semua pekerjaan, target terdekat dulu. Acara yang digeser di kalender ikut menggeser target. */
export async function loadIsoTasks(db: OpsDb, today: string): Promise<IsoTask[]> {
  const rows = await db
    .select({ id: ir.id, code: ir.formCode, date: ir.recordDate, data: ir.data, createdBy: ir.createdBy, eventId: ce.id, startAt: ce.startAt })
    .from(ir)
    .leftJoin(ce, eq(ce.id, sql`json_extract(${ir.data}, '$.eventId')`))
    .where(eq(ir.kind, "task"))
    .orderBy(desc(ir.recordDate))
    .limit(500);
  return rows.map((r) => toTask(r, today)).sort((a, b) => a.target.localeCompare(b.target));
}

export type ServiceDue = { recordId: string; mesin: string; judul: string; jenis: "maintenance" | "kalibrasi"; ulang: number; pelaksana: string; due: string };

/** Jadwal berkala di F-IB-06 yang belum punya pekerjaan open (belum ada orangnya), dengan tanggal jatuh temponya. */
export async function loadServiceDue(db: OpsDb, today: string, tasks: readonly IsoTask[]): Promise<ServiceDue[]> {
  const taken = new Set(tasks.filter((t) => t.open && t.recordId).map((t) => t.recordId));
  const rows = await db.select({ id: ir.id, data: ir.data }).from(ir).where(and(eq(ir.formCode, SERVICE_FORM), eq(ir.kind, "record")));
  return rows.flatMap((r) => {
    const v = computeIsoValues(FORM_BY_CODE[SERVICE_FORM], r.data, today);
    if (taken.has(r.id) || !isDay(v.berikutnya)) return [];
    const kalibrasi = v.jenis === "Kalibrasi";
    return [{ recordId: r.id, mesin: text(v.nama), judul: text(v.pekerjaan) || (kalibrasi ? "Kalibrasi" : "Maintenance"), jenis: kalibrasi ? "kalibrasi" as const : "maintenance" as const, ulang: Number(v.frekuensi) || 0, pelaksana: text(v.pelaksana), due: v.berikutnya }];
  });
}

/** Nama mesin & alat yang pernah dicatat (F-IB-06, F-IB-07, pekerjaan), untuk saran isian. */
export async function machineNames(db: OpsDb): Promise<string[]> {
  const name = sql<string | null>`trim(coalesce(json_extract(${ir.data}, '$.mesin'), json_extract(${ir.data}, '$.nama')))`;
  const rows = await db.selectDistinct({ name }).from(ir).where(inArray(ir.formCode, [SERVICE_FORM, "F-IB-07"])).limit(200);
  const seen = new Map(rows.filter((r) => r.name).map((r) => [r.name!.toLowerCase(), r.name!]));
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "id"));
}
