import { describe, expect, it } from "vitest";
import { can, canOpen, canWrite, readOnlyIn, titlesOf } from "@/lib/roles";

describe("peran & akses (keputusan pemilik 07/12/2026)", () => {
  it("super admin (Arel, Lukman): buka & ubah semua aplikasi", () => {
    for (const m of ["web", "keuangan", "operasional", "anak"] as const) {
      expect(canOpen(["owner"], m)).toBe(true);
      expect(readOnlyIn(["owner"], m)).toBe(false);
    }
  });

  it("pimpinan: melihat semua aplikasi, tidak bisa mengubah keuangan/situs/anak perusahaan", () => {
    const p = ["pimpinan"] as const;
    for (const m of ["web", "keuangan", "operasional", "anak"] as const) expect(canOpen(p, m)).toBe(true);
    expect(readOnlyIn(p, "keuangan")).toBe(true);
    expect(readOnlyIn(p, "web")).toBe(true);
    expect(readOnlyIn(p, "anak")).toBe(true);
    expect(canWrite(p, "keuangan")).toBe(false);
    expect(canWrite(p, "ekspedisi")).toBe(false);
    expect(canWrite(p, "stok")).toBe(false);
    // boleh: orderan, penawaran, tanda tangan
    expect(canWrite(p, "pesanan")).toBe(true);
    expect(canWrite(p, "penawaran")).toBe(true);
    expect(canWrite(p, "ttd_pimpinan")).toBe(true);
    // tetap bisa membuka halaman operasional apa pun (lihat)
    expect(can(p, "stok")).toBe(true);
    expect(can(p, "tutup_buku")).toBe(false);
    expect(can(p, "keamanan")).toBe(false);
  });

  it("keuangan (Lia, Indana): keuangan & operasional, tanpa situs & anak perusahaan", () => {
    const k = ["keuangan", "operasional"] as const;
    expect(canOpen(k, "keuangan")).toBe(true);
    expect(readOnlyIn(k, "keuangan")).toBe(false);
    expect(canOpen(k, "operasional")).toBe(true);
    expect(canOpen(k, "web")).toBe(false);
    expect(canOpen(k, "anak")).toBe(false);
  });

  it("Cepi & Lina: hanya Anak Perusahaan, tanpa operasional & keuangan", () => {
    for (const r of ["ekspedisi", "uditch"] as const) {
      expect(canOpen([r], "anak")).toBe(true);
      expect(readOnlyIn([r], "anak")).toBe(false);
      expect(canOpen([r], "operasional")).toBe(false);
      expect(canOpen([r], "keuangan")).toBe(false);
    }
  });

  it("jabatan: isian akun dulu, lalu bawaan peran", () => {
    expect(titlesOf({ roles: ["owner"], jobTitle: "IT & Customer Service", signTitle: "Pembuat Dokumen" })).toEqual({ job: "IT & Customer Service", sign: "Pembuat Dokumen" });
    expect(titlesOf({ roles: ["owner"], jobTitle: "Manager PT. Istana Block", signTitle: "" })).toEqual({ job: "Manager PT. Istana Block", sign: "Manager PT. Istana Block" });
    expect(titlesOf({ roles: ["pimpinan"] })).toEqual({ job: "Pimpinan", sign: "Pimpinan" });
  });
});
