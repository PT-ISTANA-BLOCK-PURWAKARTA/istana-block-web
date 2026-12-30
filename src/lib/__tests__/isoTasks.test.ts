import { describe, expect, it } from "vitest";
import { eventTypeOf, kindOf, moldTitle, nextTarget, openLabel, serviceValues, taskLate, taskReminder, taskTitle, type IsoTask } from "@/lib/ops/shared/isoTasks";
import { cleanIsoValues, FORM_BY_CODE } from "@/lib/ops/shared/isoForms";
import { canManageTask } from "@/lib/ops/iso-core";
import { canSchedule, canWrite } from "@/lib/roles";
import { cardRef, isDoc, pageCard, taggedIds } from "@/lib/team/core";

const task = (x: Partial<IsoTask> = {}): IsoTask => ({ id: "1", code: "F-IB-05", judul: "Ukur pH air", pjId: 7, pj: "Arel", catatan: "", target: "2026-12-30", open: true, selesai: "", late: false, eventId: null, createdBy: 1, jenis: "pekerjaan", mesin: "", dari: "", ke: "", ulang: 0, pelaksana: "", recordId: "", ...x });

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

describe("jadwal mesin", () => {
  it("ganti cetakan: judul, jenis, dan nama mesin", () => {
    expect(moldTitle("bata 8 cm", "bata 6 cm")).toBe("Ganti cetakan bata 8 cm ke bata 6 cm");
    expect(moldTitle("", "hexagon")).toBe("Ganti cetakan ke hexagon");
    expect(taskTitle({ mesin: "Mesin paving", judul: "Ganti oli" })).toBe("Mesin paving: Ganti oli");
    expect([kindOf("cetakan"), kindOf(undefined), eventTypeOf("kalibrasi")]).toEqual(["cetakan", "pekerjaan", "maintenance"]);
  });
  it("berulang dihitung dari tanggal selesai; sekali = tidak ada berikutnya", () => {
    expect(nextTarget("2026-12-30", 30)).toBe("2027-01-29");
    expect(nextTarget("2026-12-30", 0)).toBeNull();
  });
  it("selesai mengisi F-IB-06 tanpa menghapus kode alat & sertifikat lama", () => {
    const t = task({ jenis: "kalibrasi", mesin: "Timbangan", judul: "Kalibrasi tahunan", ulang: 365, pelaksana: "Vendor" });
    const v = serviceValues(t, { kode: "TB-01", sertifikat: "S-1", terakhir: "2025-12-30", keterangan: "lama" }, "2026-12-30", "Arel");
    expect(v).toMatchObject({ kode: "TB-01", sertifikat: "S-1", nama: "Timbangan", jenis: "Kalibrasi", frekuensi: 365, terakhir: "2026-12-30", keterangan: "lama", ketSelesai: "Selesai 30/12/2026 oleh Arel (Vendor)" });
    const form = FORM_BY_CODE["F-IB-06"];
    expect(cleanIsoValues(form, serviceValues(task({ jenis: "cetakan", mesin: "Mesin paving", judul: "Ganti cetakan ke hexagon" }), undefined, "2026-12-30", "Arel")).error).toBeUndefined();
  });
});

it("tautan invoice semua jenis tampil sebagai kartu", () => {
  expect(cardRef("/akuntansi/cetak/invoice/ab-1?dari=ops")).toEqual({ type: "invoice", id: "ab-1" });
  expect(pageCard("/anak-usaha/invoice-ibn/ab-1")?.title).toBe("Invoice IBN");
  expect(pageCard("/akuntansi/cetak/invoice/ab-1/termin/2")?.title).toBe("Pengajuan termin invoice");
  expect(isDoc("/anak-usaha/invoice-uditch/baru")).toBe(false);
});

it("pimpinan & manajer boleh menunjuk orang di kalender; hapus acara & isi hasil tetap kantor", () => {
  expect((["owner", "operasional", "manajer_qc", "pimpinan"] as const).every((r) => canSchedule([r]))).toBe(true);
  expect((["mandor", "qc", "satpam", "keuangan", "sopir"] as const).some((r) => canSchedule([r]))).toBe(false);
  expect(canWrite(["pimpinan"], "kalender_kelola")).toBe(false);
  expect([canManageTask(["mandor"], "F-IB-06"), canManageTask(["mandor"], "F-IB-10"), canManageTask(["satpam"], "F-IB-06")]).toEqual([true, FORM_BY_CODE["F-IB-10"].inputRoles.includes("mandor"), false]);
});
