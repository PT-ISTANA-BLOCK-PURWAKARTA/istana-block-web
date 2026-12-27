import { describe, expect, it } from "vitest";
import { canCreateGroup, cardRef, linkify, pairKey, pollDelay, previewOf } from "@/lib/team/core";

describe("pesan tim", () => {
  it("satu percakapan per pasangan", () => { expect(pairKey(9, 2)).toBe(pairKey(2, 9)); expect(pairKey(10, 9)).toBe("9:10"); });
  it("tautan dipisah dari teks, tanda baca di belakang tidak ikut", () => {
    expect(linkify("cek https://istanablock.com/operasional/pesanan/abc123?x=1. ok")).toEqual([
      { text: "cek " }, { text: "https://istanablock.com/operasional/pesanan/abc123?x=1", href: "/operasional/pesanan/abc123?x=1", internal: true }, { text: ". ok" }]);
    expect(linkify("https://istanablock.com.jahat.com/a")[0]).toMatchObject({ internal: false, href: "https://istanablock.com.jahat.com/a" });
    expect(linkify("javascript:alert(1) <b>x</b>")).toEqual([{ text: "javascript:alert(1) <b>x</b>" }]);
    expect(linkify("")).toEqual([]);
  });
  it("kartu hanya untuk rincian PO, surat jalan, invoice, uji tekan, dan form ISO", () => {
    expect(cardRef("/operasional/pesanan/abc-123456")).toEqual({ type: "pesanan", id: "abc-123456" });
    expect(cardRef("/akuntansi/dokumen/invoice/1?ok=1")).toEqual({ type: "invoice", id: "1" });
    expect(cardRef("/akuntansi/cetak/invoice/1/")).toEqual({ type: "invoice", id: "1" });
    expect(cardRef("/operasional/cetak/qc/uji-tekan/x9?rincian=1")).toEqual({ type: "uji", id: "x9" });
    expect(cardRef("/operasional/rekap-iso?dari=2026-12-01&sampai=2026-12-27&tab=form&form=F-IB-04")).toEqual({ type: "form", id: "F-IB-04", from: "2026-12-01", to: "2026-12-27" });
    for (const p of ["/operasional/rekap-iso?tab=form&form=F-IB-04", "/operasional/pesanan/baru", "/operasional/pesanan", "/operasional/pesanan/abc/ubah", "/akuntansi/dokumen/invoice/do", "/akuntansi/kas/abc", "/x"]) expect(cardRef(p)).toBeNull();
    expect(previewOf("Cek https://istanablock.com/operasional/pesanan/1 ya", 0, false)).toBe("Cek [dokumen] ya");
  });
  it("makin diam makin jarang mengecek", () => { expect([0, 3 * 60_000, 11 * 60_000].map(pollDelay)).toEqual([5000, 20000, 60000]); });
  it("cuplikan", () => { expect(previewOf(" a\n b ", 0, false)).toBe("a b"); expect(previewOf("", 2, false)).toBe("2 berkas"); expect(previewOf("rahasia", 1, true)).toBe("Pesan dihapus"); });
  it("pembuat grup", () => { expect(canCreateGroup(["satpam"])).toBe(false); expect(canCreateGroup(["operasional"])).toBe(true); });
});
