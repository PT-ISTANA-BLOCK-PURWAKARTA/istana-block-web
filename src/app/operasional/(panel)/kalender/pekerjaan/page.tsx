import { notFound, redirect } from "next/navigation";
import { BackLink, PageHead } from "@/components/erp/ui";
import { AddSwitch } from "@/components/ops/calendar/AddSwitch";
import { wibTime } from "@/components/ops/calendar/common";
import { TaskForm } from "@/components/ops/iso/TaskForm";
import { getDb } from "@/db";
import { requirePerm } from "@/lib/auth";
import { isDate, today as todayWib } from "@/lib/erp/util";
import { calendarPeople, getEvent } from "@/lib/ops/calendar";
import { canManageTask } from "@/lib/ops/iso-core";
import { loadIsoTasks, loadServiceDue, machineNames } from "@/lib/ops/iso-tasks";
import { ISO_FORMS } from "@/lib/ops/shared/isoForms";
import { isService, kindOf, TASK_KINDS } from "@/lib/ops/shared/isoTasks";
import { canSchedule } from "@/lib/roles";
import "../kalender.css";

export const metadata = { title: "Pekerjaan & jadwal mesin" };

type SP = { id?: string; jadwal?: string; jenis?: string; tanggal?: string; jam?: string; selesai?: string };
const time = (v?: string) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v ?? "") ? v : undefined);

export default async function Pekerjaan({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requirePerm("kalender");
  const sp = await searchParams;
  const today = todayWib();
  const db = await getDb();
  const [tasks, people, machines] = await Promise.all([loadIsoTasks(db, today), calendarPeople(db), machineNames(db)]);
  const common = { people, machines, today, back: "" };

  if (sp.id) {
    const task = tasks.find((t) => t.id === sp.id);
    if (!task) notFound();
    const back = `/operasional/kalender?tanggal=${task.target}&bulan=${task.target.slice(0, 7)}${task.eventId ? `&acara=${task.eventId}` : ""}`;
    const service = isService(task.jenis);
    if (!canManageTask(me.roles, task.code) || (service && !task.open)) redirect(back);
    const event = task.eventId ? await getEvent(db, me.id, task.eventId) : null;
    return (
      <>
        <BackLink href={back}>Kalender</BackLink>
        <PageHead title={service ? "Ubah jadwal mesin" : "Ubah pekerjaan"} />
        <TaskForm {...common} code={task.code} task={task} kind={task.jenis} kinds={service ? TASK_KINDS.filter(isService) : [task.jenis]} initial={event ? { jam: wibTime(event.startAt), jamSelesai: event.endAt ? wibTime(event.endAt) : "" } : {}} cancel={back} />
      </>
    );
  }

  const forms = ISO_FORMS.filter((f) => canManageTask(me.roles, f.code)).map((f) => ({ code: f.code, short: f.short }));
  if (!forms.length) redirect("/operasional/kalender");
  const due = sp.jadwal ? (await loadServiceDue(db, today, tasks)).find((d) => d.recordId === sp.jadwal) : undefined;
  if (sp.jadwal && !due) redirect("/operasional/kalender");
  const service = forms.some((f) => f.code === "F-IB-06");
  const kinds = due ? TASK_KINDS.filter(isService) : service ? TASK_KINDS : (["pekerjaan"] as const);
  const wanted = due?.jenis ?? (sp.jenis ? kindOf(sp.jenis) : kinds[0]);
  const date = isDate(sp.tanggal) && sp.tanggal >= today ? sp.tanggal : today;
  return (
    <>
      <BackLink href="/operasional/kalender">Kalender</BackLink>
      <PageHead title={due ? "Tunjuk penanggung jawab" : "Tambah ke kalender"} sub={due ? "Jadwal berkala dari form F-IB-06." : undefined}>
        {!due && canSchedule(me.roles) && <AddSwitch active="pekerjaan" tanggal={date} jam={time(sp.jam)} selesai={time(sp.selesai)} />}
      </PageHead>
      <TaskForm
        {...common} forms={due ? [] : forms} kinds={kinds} kind={(kinds as readonly string[]).includes(wanted) ? wanted : kinds[0]}
        initial={due ? { ...due, target: due.due < today ? today : due.due } : { target: date, jam: time(sp.jam), jamSelesai: time(sp.selesai) }}
        cancel="/operasional/kalender"
      />
    </>
  );
}
