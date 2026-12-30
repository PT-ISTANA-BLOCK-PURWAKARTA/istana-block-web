import { redirect } from "next/navigation";
import { BackLink, PageHead } from "@/components/erp/ui";
import { AddSwitch } from "@/components/ops/calendar/AddSwitch";
import { EventForm } from "@/components/ops/calendar/EventForm";
import { getDb } from "@/db";
import { requirePerm } from "@/lib/auth";
import { isDate, today } from "@/lib/erp/util";
import { calendarPeople } from "@/lib/ops/calendar";
import { canSchedule } from "@/lib/roles";
import "../kalender.css";

export const metadata = { title: "Tambah acara" };

export default async function AcaraBaru({ searchParams }: { searchParams: Promise<{ tanggal?: string; jam?: string; selesai?: string }> }) {
  const me = await requirePerm("kalender");
  if (!canSchedule(me.roles)) redirect("/operasional/kalender");
  const { tanggal, jam, selesai } = await searchParams;
  const time = (v?: string) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v ?? "") ? v : undefined);
  const db = await getDb();
  const people = await calendarPeople(db);
  return (
    <>
      <BackLink href="/operasional/kalender">Kalender</BackLink>
      <PageHead title="Tambah ke kalender" sub="Rapat, training, atau acara lain. Peserta yang dipilih mendapat pengingat.">
        <AddSwitch active="acara" tanggal={isDate(tanggal) ? tanggal : today()} jam={time(jam)} selesai={time(selesai)} />
      </PageHead>
      <EventForm people={people} date={isDate(tanggal) ? tanggal : today()} startTime={time(jam)} endTime={time(selesai)} />
    </>
  );
}
