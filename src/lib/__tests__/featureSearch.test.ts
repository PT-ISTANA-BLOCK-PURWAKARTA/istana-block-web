import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { featuresFor, searchFeatures } from "@/lib/erp/featureSearch";
import { ROLES, type Role } from "@/lib/roles";

const top = (roles: Role[], q: string, m: "operasional" | "keuangan" | "anak" = "operasional") => searchFeatures(featuresFor(roles), q, m).map((f) => f.href);

/** Semua alamat halaman yang benar-benar ada di folder app (tanpa grup "(panel)"). */
const pages = (function walk(dir: string, url: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), e.name.startsWith("(") ? url : `${url}/${e.name}`) : e.name === "page.tsx" ? [url || "/"] : []));
})(path.resolve(__dirname, "../../app"), "");
const patterns = pages.map((p) => new RegExp(`^${p.replace(/\[[^\]]+\]/g, "[^/]+")}$`));

describe("cari fitur", () => {
  it("setiap hasil menuju halaman yang ada, tanpa alamat dobel", () => {
    const all = featuresFor(["owner"]);
    expect(all.length).toBeGreaterThan(90);
    expect(new Set(all.map((f) => f.href)).size).toBe(all.length);
    expect(all.filter((f) => !patterns.some((p) => p.test(f.href.split(/[?#]/)[0]))).map((f) => f.href)).toEqual([]);
  });
  it("menemukan lewat nama dan sebutan sehari-hari", () => {
    expect(top(["owner"], "surat jalan")).toContain("/akuntansi/dokumen/surat-jalan");
    expect(top(["owner"], "surat jalan", "keuangan")[0]).toBe("/akuntansi/dokumen/surat-jalan");
    expect(top(["owner"], "opnam")[0]).toBe("/operasional/stok/opname");
    expect(top(["owner"], "PO")).toContain("/operasional/pesanan");
    expect(top(["owner"], "jadwal rapat")[0]).toBe("/operasional/kalender");
    expect(top(["owner"], "u-ditch invoice", "anak")[0]).toBe("/anak-usaha/invoice-uditch");
    expect(top(["owner"], "zzzz")).toEqual([]);
    expect(top(["owner"], "  ")).toEqual([]);
  });
  it("tidak menampilkan yang di luar hak akses", () => {
    const apps = (r: Role[]) => [...new Set(featuresFor(r).map((f) => f.module))];
    expect(apps(["satpam"])).toEqual(["operasional"]);
    expect(featuresFor(["satpam"]).some((f) => f.href === "/operasional/laporan")).toBe(false);
    expect(featuresFor(["uditch"]).some((f) => f.href === "/anak-usaha/dana-cepi")).toBe(false);
    // Sejak 30/12 pimpinan boleh mengatur jadwal kalender (permintaan pemilik); petugas lapangan tidak.
    expect(featuresFor(["pimpinan"]).some((f) => f.href === "/operasional/kalender/baru")).toBe(true);
    expect(featuresFor(["mandor"]).some((f) => f.href === "/operasional/kalender/baru")).toBe(false);
    expect(featuresFor(["keuangan"]).some((f) => f.href === "/internal/pengguna")).toBe(false);
    for (const r of ROLES) expect(() => featuresFor([r])).not.toThrow();
  });
});
