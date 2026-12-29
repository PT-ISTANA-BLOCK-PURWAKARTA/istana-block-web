import { describe, expect, it } from "vitest";
import { change, comparePeriod, periodHistory, periodLabel, rangeText, shiftPeriod, startOf, toDays, type DayStat } from "@/lib/visitCompare";

const d = (day: string, v: number, wa = 0): DayStat => ({ day, v, wa, back: 0, seen: 0, other: 0 });

describe("perbandingan pengunjung", () => {
  it("awal periode", () => {
    expect(startOf("minggu", "2027-01-03")).toBe("2026-12-28");
    expect(startOf("bulan", "2026-12-29")).toBe("2026-12-01");
    expect([1, 3, 4, 12].map((m) => startOf("kuartal", `2026-${String(m).padStart(2, "0")}-15`))).toEqual(["2026-01-01", "2026-01-01", "2026-04-01", "2026-10-01"]);
    expect(startOf("tahun", "2026-12-29")).toBe("2026-01-01");
  });
  it("geser periode, akhir bulan & tahun kabisat", () => {
    expect(shiftPeriod("bulan", "2027-03-31", -1)).toBe("2027-02-28");
    expect(shiftPeriod("kuartal", "2027-01-01", -1)).toBe("2026-10-01");
    expect(shiftPeriod("tahun", "2028-02-29", -1)).toBe("2027-02-28");
    expect(shiftPeriod("minggu", "2027-01-04", -1)).toBe("2026-12-28");
  });
  it("dibanding sampai hari yang sama", () => {
    const days = [d("2026-12-28", 10, 1), d("2026-12-29", 20), d("2026-12-30", 99), d("2027-01-04", 30, 3), d("2027-01-05", 30)];
    const c = comparePeriod(days, "minggu", "2027-01-05");
    expect([c.now.v, c.before.v, c.before.from, c.before.to, c.data]).toEqual([60, 30, "2026-12-28", "2026-12-29", "ada"]);
    expect(change(c.now.v, c.before.v)).toBe(1);
  });
  it("pembanding tanpa catatan tidak dianggap nol", () => {
    const days = [d("2026-12-28", 10), d("2027-01-30", 5)];
    expect(comparePeriod(days, "minggu", "2026-12-29").data).toBe("belum");
    expect(comparePeriod(days, "bulan", "2027-01-05").data).toBe("belum");
    expect(comparePeriod(days, "bulan", "2027-01-30").data).toBe("sebagian");
    expect(comparePeriod(days, "bulan", "2026-12-29").nowPartial).toBe(true);
    expect(comparePeriod([], "tahun", "2026-12-29").now.v).toBe(0);
    expect(change(5, 0)).toBeNull();
  });
  it("riwayat: periode penuh, terbaru dulu, berhenti di catatan pertama", () => {
    const days = [d("2026-12-28", 10), d("2027-01-01", 7), d("2027-02-02", 1)];
    expect(periodHistory(days, "bulan", "2027-02-10", 12).map((p) => [p.label, p.v])).toEqual([["Feb 2027", 1], ["Jan 2027", 7], ["Des 2026", 10]]);
    expect(periodHistory(days, "kuartal", "2027-02-10", 8).map((p) => p.label)).toEqual(["Kuartal 1 2027", "Kuartal 4 2026"]);
    expect(periodHistory([], "bulan", "2027-02-10", 12)).toEqual([]);
  });
  it("tulisan rentang", () => {
    expect(rangeText("2026-12-01", "2026-12-29")).toBe("1–29 Des 2026");
    expect(rangeText("2026-10-01", "2026-12-29")).toBe("1 Okt – 29 Des 2026");
    expect(periodLabel("minggu", "2026-12-28")).toBe("28 Des 2026 – 3 Jan 2027");
    expect(rangeText("2027-01-01", "2027-01-01")).toBe("1 Jan 2027");
  });
  it("jenis hitungan digabung per hari", () => {
    expect(toDays([{ day: "2026-12-29", kind: "wa", n: 2 }, { day: "2026-12-28", kind: "telepon", n: 1 }, { day: "2026-12-28", kind: "email", n: 1 }, { day: "2026-12-28", kind: "x", n: 9 }])).toEqual([
      { day: "2026-12-28", v: 0, wa: 0, back: 0, seen: 0, other: 2 }, { day: "2026-12-29", v: 0, wa: 2, back: 0, seen: 0, other: 0 },
    ]);
  });
});
