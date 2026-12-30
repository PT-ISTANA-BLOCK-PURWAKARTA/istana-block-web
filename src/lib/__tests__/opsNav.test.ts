import { describe, expect, it } from "vitest";
import { activeItem } from "@/components/panel/activeItem";
import { ADJUST_BASE, adjustArea } from "@/lib/erp/adjustPath";
import { sourceHref } from "@/lib/erp/links";
import { allowed, KEUANGAN_ITEMS, OPS_GROUPS, OPS_MENU } from "@/lib/erp/menus";
import { defaultFavorites, validFavorites } from "@/lib/erp/opsFavorites";
import { canWrite, ROLES, type Role } from "@/lib/roles";

const itemsFor = (roles: Role[]) =>
  OPS_MENU.flatMap((e) => {
    const tabs = e.tabs.filter((t) => allowed(roles, t));
    return tabs.length ? [{ href: tabs[0].href, label: e.label, icon: e.icon, group: e.group, also: tabs.slice(1).map((t) => t.href) }] : [];
  });

describe("menu Operasional", () => {
  it("setiap kelompok punya ikon, jadi tidak ada menu yang hilang dari menu samping", () => {
    const known = OPS_GROUPS.map((g) => g.label);
    for (const e of OPS_MENU) if (e.group) expect(known).toContain(e.group);
  });
  it("menu bawah HP: 4 menu berbeda yang boleh dibuka, untuk semua peran", () => {
    for (const r of ROLES) {
      const items = itemsFor([r]), fav = defaultFavorites([r], items);
      expect(fav).toHaveLength(Math.min(4, items.length));
      expect(new Set(fav).size).toBe(fav.length);
      for (const h of fav) expect(items.some((i) => i.href === h)).toBe(true);
    }
  });
  it("pilihan tersimpan yang tidak boleh dibuka lagi dibuang", () => {
    const items = itemsFor(["satpam"]);
    expect(validFavorites(["/operasional/keamanan", items[0].href, items[0].href], items)).toEqual([items[0].href]);
    expect(validFavorites(["/tidak-ada"], items)).toBeNull();
    expect(validFavorites("rusak", items)).toBeNull();
  });
  it("menu aktif mengikuti alamat terpanjang; beranda hanya bila sama persis", () => {
    const items = itemsFor(["owner"]);
    expect(activeItem(items, "/operasional/stok/penyesuaian/abc")?.label).toBe("Stok");
    expect(activeItem(items, "/operasional")?.label).toBe("Ringkasan");
    expect(activeItem(items, "/operasional/halaman-lain")).toBeUndefined();
  });
});

describe("penyesuaian stok di dua aplikasi", () => {
  it("Keuangan punya menunya, dan jurnal penyesuaian membuka halaman Keuangan", () => {
    expect(KEUANGAN_ITEMS.some((i) => i.href === ADJUST_BASE.keuangan && i.group === "Persediaan")).toBe(true);
    expect(sourceHref("penyesuaian", "x1", "j1")).toBe(`${ADJUST_BASE.keuangan}/x1`);
  });
  it("alamat kembali hanya dua pilihan sah", () => {
    expect(adjustArea("keuangan")).toBe("keuangan");
    for (const v of ["https://jahat.example", null, undefined, ""]) expect(adjustArea(v)).toBe("operasional");
  });
  it("yang boleh mencatat: pemilik, gudang, QC Beton, keuangan; pimpinan & penjualan tidak", () => {
    const may = ROLES.filter((r) => canWrite([r], "stok") || canWrite([r], "keuangan"));
    expect([...may].sort()).toEqual(["gudang", "keuangan", "owner", "qcbeton"]);
  });
});
