import { describe, expect, it } from "vitest";
import { contactKind, isBot, parseHit, sourceOf } from "@/lib/siteStats";

const src = (ref: string, q = "") => sourceOf(ref, q, "istanablock.com");
describe("penghitung situs", () => {
  it("asal kunjungan", () => {
    expect(src("")).toBe("Langsung");
    expect(src("https://www.istanablock.com/produk")).toBe("Langsung");
    expect(src("https://www.google.co.id/")).toBe("Google");
    expect(src("https://www.google.com/", "?gclid=abc")).toBe("Iklan Google");
    expect(src("https://maps.google.com/")).toBe("Google Maps");
    expect(src("", "?utm_source=gbp")).toBe("Google Maps");
    expect(src("https://l.instagram.com/")).toBe("Facebook / Instagram");
    expect(src("https://l.wl.co/")).toBe("Situs lain");
  });
  it("hanya klik ke nomor kami, bukan tombol bagikan", () => {
    expect(contactKind("https://wa.me/6281234567890?text=halo")).toBe("wa");
    expect(contactKind("https://api.whatsapp.com/send?phone=6281234567890")).toBe("wa");
    expect(contactKind("https://wa.me/?text=lihat")).toBeNull();
    expect(contactKind("tel:+6281234567890")).toBe("telepon");
    expect(contactKind("mailto:cs@istanablock.com")).toBe("email");
    expect(contactKind("mailto:?subject=x")).toBeNull();
    expect(contactKind("/kontak")).toBeNull();
  });
  it("menolak kiriman ngawur", () => {
    expect(parseHit({ k: ["lihat", "pengunjung"], p: "/produk/u-ditch", s: "Google" })).toEqual({ kinds: ["lihat", "pengunjung"], path: "/produk/u-ditch", source: "Google" });
    expect(parseHit({ k: ["wa"], p: "/", s: "<b>" })?.source).toBe("Langsung");
    for (const bad of [null, 3, {}, { k: ["x"], p: "/" }, { k: [], p: "/" }, { k: ["wa"], p: "/a?b=1" }, { k: ["wa"], p: "https://x.com" }, { k: ["wa"], p: `/${"a".repeat(200)}` }]) expect(parseHit(bad)).toBeNull();
  });
  it("robot", () => {
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36")).toBe(false);
  });
});
