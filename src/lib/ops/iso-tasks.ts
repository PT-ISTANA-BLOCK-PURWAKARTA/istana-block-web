// Pekerjaan open Form ISO (permintaan pemilik 28/12): punya penanggung jawab & target, terhubung ke satu acara kalender.
// Disimpan di iso_records kind "task" (bukan rekaman mutu: tidak ikut rekap, hitungan, maupun Excel). Dipakai cron juga: impor relatif.
import { desc, eq, sql } from "drizzle-orm";
import * as schema from "../../db/schema";
import type { OpsDb } from "./push";
import type { IsoCode } from "./shared/isoForms";
import { taskLate, type IsoTask } from "./shared/isoTasks";
import { wibDate } from "./shared/period";

const ir = schema.isoRecords;
const ce = schema.calendarEvents;

/** Semua pekerjaan, target terdekat dulu. Acara yang digeser di kalender ikut menggeser target. */
export async function loadIsoTasks(db: OpsDb, today: string): Promise<IsoTask[]> {
  const rows = await db
    .select({ id: ir.id, code: ir.formCode, date: ir.recordDate, data: ir.data, createdBy: ir.createdBy, eventId: ce.id, startAt: ce.startAt })
    .from(ir)
    .leftJoin(ce, eq(ce.id, sql`json_extract(${ir.data}, '$.eventId')`))
    .where(eq(ir.kind, "task"))
    .orderBy(desc(ir.recordDate))
    .limit(500);
  return rows
    .map((r): IsoTask => {
      const s = (k: string) => (r.data[k] === null || r.data[k] === undefined ? "" : String(r.data[k]));
      const open = s("status") !== "Closed";
      const target = r.startAt ? wibDate(r.startAt) : r.date;
      return { id: r.id, code: r.code as IsoCode, judul: s("judul"), pjId: Number(r.data.pjId) || 0, pj: s("pj"), catatan: s("catatan"), target, open, selesai: s("selesai"), late: taskLate(open, target, today), eventId: r.eventId, createdBy: r.createdBy };
    })
    .sort((a, b) => a.target.localeCompare(b.target));
}
