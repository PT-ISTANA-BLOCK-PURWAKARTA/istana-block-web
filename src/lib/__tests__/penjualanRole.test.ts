import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { featuresFor } from "@/lib/erp/featureSearch";
import { can, canOpen, canWrite, moduleHome, readOnlyIn, salesOnly, type Role } from "@/lib/roles";

const SALSA: Role[] = ["operasional", "penjualan"];
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));

describe("peran Penjualan (Salsa, keputusan pemilik 28/12/2026)", () => {
  it("membuka Keuangan langsung ke invoice, tanpa hak keuangan penuh", () => {
    expect(canOpen(SALSA, "keuangan")).toBe(true);
    expect(salesOnly(SALSA)).toBe(true);
    expect(moduleHome(SALSA, "keuangan")).toBe("/akuntansi/dokumen/invoice");
    expect(readOnlyIn(SALSA, "keuangan")).toBe(false);
    expect(canWrite(SALSA, "jual")).toBe(true);
    for (const p of ["keuangan", "lihat_keuangan", "tutup_buku", "lihat_anak"] as const) expect(can(SALSA, p)).toBe(false);
  });

  it("peran lain tidak berubah", () => {
    for (const r of ["owner", "keuangan", "pimpinan"] as Role[]) expect(salesOnly([r])).toBe(false);
    for (const r of ["operasional", "gudang", "qc", "uditch", "ekspedisi"] as Role[]) expect(canOpen([r], "keuangan")).toBe(false);
    expect(moduleHome(["keuangan"], "keuangan")).toBe("/akuntansi");
    expect(can(["pimpinan"], "jual")).toBe(false);
  });

  it("cari fitur Keuangan hanya berisi dokumen penjualan", () => {
    expect(featuresFor(SALSA).filter((f) => f.module === "keuangan").map((f) => f.href).sort()).toEqual(["/akuntansi/dokumen/invoice", "/akuntansi/dokumen/penawaran", "/akuntansi/dokumen/surat-jalan"]);
  });

  it("penjaga penjualan hanya dipakai di halaman & aksi penjualan; sisanya tetap requireModule", () => {
    const used = files("src/app").filter((f) => /\.tsx?$/.test(f) && /requireSales(Write)?\(/.test(readFileSync(f, "utf8"))).map((f) => f.replace(/\\/g, "/"));
    const ok = /akuntansi\/\(panel\)\/(layout|profil\/page|dokumen\/(penawaran|invoice|surat-jalan)\/.*)\.tsx$|akuntansi\/actions\/(documents|deliveryOrders|deliveryEdit)\.ts$|akuntansi\/cetak\/tagihan-do\//;
    expect(used.filter((f) => !ok.test(f))).toEqual([]);
    // Semua halaman Keuangan punya penjaga sendiri (langsung, atau lewat reportContext / komponen laporan / Adjustments.tsx).
    const open = files("src/app/akuntansi/(panel)").filter((f) => f.endsWith("page.tsx")).filter((f) => !/requireModule\("keuangan"\)|requireSales\(\)|reportContext\(\)|ZahirReportPage|AgingReport|OpeningImportPage|<Adjustment\w+ area="keuangan"/.test(readFileSync(f, "utf8")));
    expect(open).toEqual([]);
  });
});
