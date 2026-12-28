import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stillOpen } from "@/lib/erp/invoiceStanding";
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
    // Semua halaman Keuangan punya penjaga sendiri (langsung, atau lewat reportContext / komponen laporan).
    const open = files("src/app/akuntansi/(panel)").filter((f) => f.endsWith("page.tsx")).filter((f) => !/requireModule\("keuangan"\)|requireSales\(\)|reportContext\(\)|ZahirReportPage|AgingReport|OpeningImportPage/.test(readFileSync(f, "utf8")));
    expect(open).toEqual([]);
  });
});

describe("Buat PO & sopir dari daftar invoice", () => {
  const row = { status: "dikonfirmasi", name: "Paving Bata 6 cm", rest: 40, blind: 0 };
  it("hanya selama masih ada barang yang belum dibuatkan surat jalan", () => {
    expect(stillOpen(row)).toBe(true);
    expect(stillOpen({ ...row, status: "dikirim_sebagian" })).toBe(true);
    expect(stillOpen({ ...row, rest: 0 })).toBe(false);
    expect(stillOpen({ ...row, name: "Ongkos kirim" })).toBe(false);
    expect(stillOpen({ ...row, status: "batal", rest: 0 })).toBe(true);
  });
  it("PO terkirim / selesai / impor tanpa rincian tidak ditawari lagi (stok tidak terpotong dua kali)", () => {
    for (const status of ["terkirim", "selesai"]) expect(stillOpen({ ...row, status })).toBe(false);
    expect(stillOpen({ ...row, blind: 1 })).toBe(false);
  });
});
