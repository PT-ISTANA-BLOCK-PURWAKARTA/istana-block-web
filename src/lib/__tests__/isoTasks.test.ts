import { describe, expect, it } from "vitest";
import { openLabel, taskLate, taskReminder, type IsoTask } from "@/lib/ops/shared/isoTasks";
import { cardRef, isDoc, pageCard, taggedIds } from "@/lib/team/core";

const task = (x: Partial<IsoTask> = {}): IsoTask => ({ id: "1", code: "F-IB-05", judul: "Ukur pH air", pjId: 7, pj: "Arel", catatan: "", target: "2026-12-30", open: true, selesai: "", late: false, eventId: null, createdBy: 1, ...x });

describe("pekerjaan open Form ISO", () => {
  it("terlambat hanya bila masih open dan lewat target", () => {
    expect(taskLate(true, "2026-12-27", "2026-12-28")).toBe(true);
    expect(taskLate(true, "2026-12-28", "2026-12-28")).toBe(false);
    expect(taskLate(false, "2026-12-01", "2026-12-28")).toBe(false);
  });
  it("pengingat menandai penanggung jawab", () => {
    const text = taskReminder(task({ late: true }));
    expect(text).toBe("Pengingat @Arel: Ukur pH air (F-IB-05), target 30/12/2026, sudah lewat target.");
    expect(taggedIds(text, [{ id: 7, name: "Arel" }, { id: 8, name: "Lukman" }])).toEqual([7]);
  });
  it("monitoring lingkungan kosong = open; form lain tidak", () => {
    expect(openLabel("F-IB-05", 0, [])).toBe("Open");
    expect(openLabel("F-IB-05", 3, [])).toBe("");
    expect(openLabel("F-IB-06", 0, [])).toBe("");
    expect(openLabel("F-IB-05", 3, [task(), task({ open: false })])).toBe("1 open");
  });
});

it("tautan invoice semua jenis tampil sebagai kartu", () => {
  expect(cardRef("/akuntansi/cetak/invoice/ab-1?dari=ops")).toEqual({ type: "invoice", id: "ab-1" });
  expect(pageCard("/anak-usaha/invoice-ibn/ab-1")?.title).toBe("Invoice IBN");
  expect(pageCard("/akuntansi/cetak/invoice/ab-1/termin/2")?.title).toBe("Pengajuan termin invoice");
  expect(isDoc("/anak-usaha/invoice-uditch/baru")).toBe(false);
});
