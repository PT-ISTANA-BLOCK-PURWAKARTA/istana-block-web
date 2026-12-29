import { describe, expect, it } from "vitest";
import { isMultiDay, layoutDay, resizeEnd, shiftWith, snap, toMin, toTime, weekDays } from "@/components/ops/calendar/schedule";

const ev = (id: string, day: string, from: string, to: string | null, toDay = day) => ({ id, startAt: new Date(`${day}T${from}:00+07:00`).toISOString(), endAt: to ? new Date(`${toDay}T${to}:00+07:00`).toISOString() : null });
const at = (list: ReturnType<typeof layoutDay<ReturnType<typeof ev>>>) => list.map((b) => [b.event.id, b.start, b.end, b.col, b.cols]);

describe("jadwal kalender", () => {
  it("minggu mulai Senin, juga lintas tahun", () => {
    expect(weekDays("2026-12-27")).toEqual(["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
    expect(weekDays("2027-01-01")[0]).toBe("2026-12-28");
    expect(weekDays("2026-12-28")[0]).toBe("2026-12-28");
  });
  it("jam WIB, bukan UTC", () => {
    expect(at(layoutDay([ev("a", "2026-12-28", "05:30", "06:30")], "2026-12-28"))).toEqual([["a", 330, 390, 0, 1]]);
    expect(layoutDay([ev("a", "2026-12-28", "05:30", "06:30")], "2026-12-27")).toEqual([]);
  });
  it("acara bentrok berdampingan, yang beruntun tidak", () => {
    const d = "2026-12-28";
    expect(at(layoutDay([ev("c", d, "11:00", "12:00"), ev("a", d, "09:00", "10:30"), ev("b", d, "10:00", "11:00")], d))).toEqual([["a", 540, 630, 0, 2], ["b", 600, 660, 1, 2], ["c", 660, 720, 0, 1]]);
  });
  it("kolom kosong dipakai lagi dalam satu kelompok", () => {
    const d = "2026-12-28";
    expect(at(layoutDay([ev("a", d, "09:00", "12:00"), ev("b", d, "09:00", "10:00"), ev("c", d, "10:00", "11:00")], d)).map((x) => [x[0], x[3], x[4]])).toEqual([["a", 0, 2], ["b", 1, 2], ["c", 1, 2]]);
  });
  it("tanpa jam selesai = 1 jam; acara pendek & larut tetap terlihat", () => {
    const d = "2026-12-28";
    expect(at(layoutDay([ev("a", d, "09:00", null)], d))[0].slice(1, 3)).toEqual([540, 600]);
    expect(at(layoutDay([ev("a", d, "09:00", "09:05")], d))[0].slice(1, 3)).toEqual([540, 570]);
    expect(at(layoutDay([ev("a", d, "23:50", null)], d))[0].slice(1, 3)).toEqual([1410, 1440]);
  });
  it("lintas hari tidak masuk kolom jam", () => {
    const e = ev("a", "2026-12-28", "22:00", "02:00", "2026-12-29");
    expect(isMultiDay(e)).toBe(true);
    expect(layoutDay([e], "2026-12-28")).toEqual([]);
  });
  it("tarik tepi bawah: kelipatan 15 menit, minimal 15 menit, tidak lewat hari", () => {
    expect(resizeEnd(540, 688)).toBe(690);
    expect(resizeEnd(540, 300)).toBe(555);
    expect(resizeEnd(1380, 1440)).toBe(1425);
  });
  it("acara berikutnya bergeser sebanyak hari yang sama", () => {
    expect(shiftWith("2027-01-04", "2026-12-28", "2026-12-28")).toBe("2027-01-04");
    expect(shiftWith("2027-01-04", "2026-12-28", "2026-12-30")).toBe("2027-01-06");
    expect(shiftWith("2027-03-01", "2027-01-04", "2027-01-03")).toBe("2027-02-28");
  });
  it("ubah jam", () => {
    expect(toMin("09:45")).toBe(585);
    expect(toTime(585)).toBe("09:45");
    expect(snap(592)).toBe(585);
  });
});
