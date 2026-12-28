import { describe, expect, it } from "vitest";
import { OPS_MENU } from "@/lib/erp/menus";
import { cardRef, isDoc, pageCard, splitTags, suggestTags, taggedIds, tagQuery } from "@/lib/team/core";

const names = ["Ahmad", "Ahmad Rizziq", "Arel", "Lukman Nul Hakim"];
const tags = (t: string) => splitTags(t, names).map((p) => p.tag).filter(Boolean);

describe("tag orang", () => {
  it("nama terpanjang menang, huruf besar-kecil bebas, isi tidak berubah", () => {
    const t = "halo @ahmad rizziq dan @Arel, tolong cek (@Lukman Nul Hakim)";
    expect(tags(t)).toEqual(["Ahmad Rizziq", "Arel", "Lukman Nul Hakim"]);
    expect(splitTags(t, names).map((p) => p.text).join("")).toBe(t);
  });
  it("bukan tag: alamat email, nama yang bersambung, nama tak dikenal", () => {
    expect(tags("cs@Arel @Arelia @Budi @")).toEqual([]);
  });
  it("id yang ditandai; @Semua = seluruh anggota", () => {
    const m = [{ id: 1, name: "Arel" }, { id: 2, name: "Ahmad" }, { id: 3, name: "Ahmad Rizziq" }];
    expect(taggedIds("@Ahmad Rizziq cek", m)).toEqual([3]);
    expect(taggedIds("@semua rapat", m)).toEqual([1, 2, 3]);
    expect(taggedIds("tanpa tag", m)).toEqual([]);
  });
  it("mendeteksi tag yang sedang diketik dan memberi saran", () => {
    expect(tagQuery("hai @ar", 7)).toEqual({ start: 4, q: "ar" });
    expect(tagQuery("a@ar", 4)).toBeNull();
    expect(suggestTags("nul", names)).toEqual(["Lukman Nul Hakim"]);
    expect(suggestTags("Arel ", names)).toEqual([]);
    expect(suggestTags("", names)).toHaveLength(4);
  });
});

describe("kartu form", () => {
  it("mengenali form lain tanpa server", () => {
    expect(pageCard("/operasional/cetak/insiden/abc")?.title).toBe("Laporan insiden (F-IB-18)");
    expect(pageCard("/operasional/cetak/qc/mix?from=2026-12-01&to=2026-12-28")?.lines).toEqual(["Periode 01/12/2026 – 28/12/2026"]);
    expect(isDoc("/akuntansi/dokumen/penawaran/baru")).toBe(false);
    expect(cardRef("/akuntansi/cetak/surat-jalan/12")).toEqual({ type: "pengiriman", id: "12" });
    expect(cardRef("/akuntansi/dokumen/surat-jalan/baru")).toBeNull();
  });
});

it("Form ISO berdiri sendiri di paling bawah menu Operasional", () => {
  expect(OPS_MENU.at(-1)).toMatchObject({ label: "Form ISO", bottom: true });
  expect(OPS_MENU.at(-1)?.group).toBeUndefined();
});
