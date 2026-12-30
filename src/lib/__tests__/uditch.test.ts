import { describe, expect, it } from "vitest";
import { parseMeters, uditchEstimate, uditchSizes, uditchWaText } from "@/lib/uditch";

const row = (group: string, variant: string, price: number | null, detail = "") => ({ group, variant, detail, price, unit: "unit" });
const rows = [
  row("U-Ditch (lebar × tinggi × panjang, mm)", "300 × 400 × 1200", 200_000, "196,1 kg"),
  row("U-Ditch (lebar × tinggi × panjang, mm)", "400 × 400 × 1200", null),
  row("Cover heavy duty", "300 × 600", 130_000, "beban titik 5 ton"),
  row("Cover light duty", "300 × 600", null),
  row("Cover", "400 × 400", null),
];
const [a, b] = uditchSizes(rows);
const [hd, ld] = a.covers;

describe("pilihan ukuran U-Ditch", () => {
  it("ukuran & cover selebar U-Ditch dibaca dari tabel harga", () => {
    expect([a.label, a.price, hd.price, ld.price]).toEqual(["30×40", 200_000, 130_000, null]);
    expect([b.label, b.price, b.covers]).toEqual(["40×40", null, []]);
  });
  it("meter → unit dibulatkan ke atas, 2 cover per unit", () => {
    expect(uditchEstimate(a, hd, 12)).toEqual({ units: 10, covers: 20, total: 4_600_000 });
    expect(uditchEstimate(a, undefined, 12.1).units).toBe(11);
    expect(uditchEstimate(a, undefined, 3.6).units).toBe(3);
  });
  it("harga kosong tidak ditebak", () => {
    expect(uditchEstimate(a, ld, 12).total).toBeNull();
    expect(uditchEstimate(b, undefined, 12).total).toBeNull();
  });
  it("isian meter", () => expect(["25,5", "1.200", "60", "", "abc", "-3", "0"].map(parseMeters)).toEqual([25.5, 1200, 60, null, null, null, null]));
  it("pesan WhatsApp lengkap", () => {
    const t = uditchWaText(a, hd, 12, true);
    for (const s of ["iklan Google", "30×40 cm", "12 m saluran = 10 unit", "Cover heavy duty, 20 pcs", "Rp4.600.000", "Lokasi kirim", "harga terbaiknya"]) expect(t).toContain(s);
    expect(uditchWaText(a, undefined, null)).toContain("Jumlah: ...");
  });
});
