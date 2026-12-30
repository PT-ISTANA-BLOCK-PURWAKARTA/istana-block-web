import { notFound, redirect } from "next/navigation";
import { BackLink, PageHead } from "@/components/erp/ui";
import { EventForm } from "@/components/ops/calendar/EventForm";
import { wibKey } from "@/components/ops/calendar/common";
import { getDb } from "@/db";
import { requirePerm } from "@/lib/auth";
import { calendarPeople, getEvent } from "@/lib/ops/calendar";
import { today } from "@/lib/erp/util";
import { loadIsoTasks } from "@/lib/ops/iso-tasks";
import { taskEditUrl } from "@/lib/ops/shared/isoTasks";
import { canSchedule } from "@/lib/roles";
import "../../kalender.css";

export const metadata = { title: "Ubah acara" };

export default async function UbahAcara({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePerm("kalender");
  const { id } = await params;
  const db = await getDb();
  // Acara milik pekerjaan diubah lewat pekerjaannya (penanggung jawab, target, F-IB-06).
  const task = (await loadIsoTasks(db, today())).find((t) => t.eventId === id);
  if (task) redirect(taskEditUrl(task.id));
  if (!canSchedule(me.roles)) redirect(`/operasional/kalender?acara=${encodeURIComponent(id)}`);
  const [event, people] = await Promise.all([getEvent(db, me.id, id), calendarPeople(db)]);
  if (!event) notFound();
  // Peserta lama yang sudah tidak punya izin kalender tetap tampil sebagai pilihan agar tidak hilang diam-diam.
  const known = new Set(people.map((p) => p.id));
  const all = [...people, ...event.participants.filter((p) => !known.has(p.userId)).map((p) => ({ id: p.userId, name: p.name, role: p.role }))];
  return (
    <>
      <BackLink href={`/operasional/kalender?acara=${event.id}&bulan=${wibKey(event.startAt).slice(0, 7)}`}>Kalender</BackLink>
      <PageHead title="Ubah acara" sub={event.seriesId ? "Bagian dari jadwal berulang: pilih di bawah, hanya acara ini atau semua berikutnya." : undefined} />
      <EventForm people={all} event={event} date={wibKey(event.startAt)} />
    </>
  );
}
