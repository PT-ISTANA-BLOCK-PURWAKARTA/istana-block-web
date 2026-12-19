// Pilihan sopir & kendaraan untuk "Buat PO & sopir" (invoice) dan Ubah surat jalan — 19/12/2026.
// Sopir diberi keterangan jadwal hari ini (aktif / istirahat / libur, diisi satpam) dan tugas yang masih berjalan, seperti di app kirim.
import { asc, eq, or, sql } from "drizzle-orm";
import { schema } from "@/db";
import type { DB } from "@/lib/erp/server";
import { today } from "@/lib/erp/util";

export type AssignOption = { value: string; label: string; hint?: string };

/** Sopir & kendaraan aktif (ditambah yang sedang terpasang di surat jalan walau sudah nonaktif). */
export async function assignOptions(db: DB, keep: { driverId?: string | null; vehicleId?: string | null } = {}): Promise<{ drivers: AssignOption[]; vehicles: AssignOption[] }> {
  const [drivers, vehicles, schedule, running] = await Promise.all([
    db.select({ id: schema.drivers.id, name: schema.drivers.name, active: schema.drivers.active }).from(schema.drivers)
      .where(keep.driverId ? or(eq(schema.drivers.active, true), eq(schema.drivers.id, keep.driverId)) : eq(schema.drivers.active, true)).orderBy(asc(schema.drivers.name)),
    db.select({ id: schema.vehicles.id, plate: schema.vehicles.plate, name: schema.vehicles.name, active: schema.vehicles.active }).from(schema.vehicles)
      .where(keep.vehicleId ? or(eq(schema.vehicles.active, true), eq(schema.vehicles.id, keep.vehicleId)) : eq(schema.vehicles.active, true)).orderBy(asc(schema.vehicles.plate)),
    db.all<{ driverId: string; status: string; untilTime: string | null }>(sql`select driver_id driverId, status, until_time untilTime from ops_driver_schedules where day = ${today()}`),
    db.all<{ driverId: string; n: number }>(sql`select driver_id driverId, count(*) n from ops_deliveries where driver_id is not null and status in ('dijadwalkan','dimuat','berangkat','tiba','tertunda') group by driver_id`),
  ]);
  const dayOf = new Map(schedule.map((s) => [s.driverId, s]));
  const busy = new Map(running.map((r) => [r.driverId, Number(r.n) || 0]));
  return {
    drivers: drivers.map((d) => {
      const s = dayOf.get(d.id);
      const day = !s ? null : s.status === "aktif" ? "aktif hari ini" : s.status === "istirahat" ? `istirahat${s.untilTime ? ` s/d ${s.untilTime}` : ""}` : "libur hari ini";
      const n = busy.get(d.id) ?? 0;
      const hint = [!d.active ? "nonaktif" : null, day, n ? `${n} tugas berjalan` : null].filter(Boolean).join(" · ");
      return { value: d.id, label: d.name, ...(hint ? { hint } : {}) };
    }),
    vehicles: vehicles.map((v) => ({ value: v.id, label: v.plate, ...(v.name || !v.active ? { hint: [v.name || null, !v.active ? "nonaktif" : null].filter(Boolean).join(" · ") } : {}) })),
  };
}
