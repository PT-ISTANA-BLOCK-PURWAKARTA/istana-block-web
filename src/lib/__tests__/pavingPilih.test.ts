import { describe, expect, it } from "vitest";
import { pavingEstimate, pavingTypes, pavingWaText } from "@/lib/pavingPilih";

const row = (variant: string, detail: string, price: number | null, unit = "m²", group = "Paving block (material)") => ({ group, variant, detail, price, unit });
const rows = [
  row("Truepave / bata 21 × 10,5 cm", "44 pcs/m² · tebal 6 cm", 100_000),
  row("Truepave / bata 21 × 10,5 cm", "44 pcs/m² · tebal 8 cm", 120_000),
  row("Hexagon / segi enam 20 × 20 cm", "27 pcs/m² · abu & merah", 105_000),
  row("Hexagon setengah (trapesium)", "pelengkap tepi", null, "pcs"),
  row("Grass block 45 × 30 cm", "7,5 pcs/m² · tebal 6 & 8 cm", null),
  row("Merah / hitam", "", 10_000, "m²", "Tambahan warna"),
];
const [bata, hex, grass] = pavingTypes(rows);

describe("pilihan jenis paving", () => {
  it("harga per tebal & warna dari tabel harga", () => {
    expect(bata.thick).toEqual([{ cm: 6, price: 100_000 }, { cm: 8, price: 120_000 }]);
    expect(hex.thick).toEqual([{ cm: 6, price: 105_000 }]);
    expect(bata.colors.map((c) => c.extra)).toEqual([0, 10_000, 10_000]);
    expect(grass.colors.map((c) => c.key)).toEqual(["N"]);
  });
  it("hanya tebal 6 dan 8 cm", () => expect([bata, hex, grass].flatMap((t) => t.thick.map((x) => x.cm)).every((x) => x === 6 || x === 8)).toBe(true));
  it("luas → keping & total", () => {
    expect(pavingEstimate(bata, bata.thick[1], bata.colors[1], 65)).toEqual({ perM2: 130_000, pcs: 2860, total: 8_450_000 });
    expect(pavingEstimate(hex, hex.thick[0], hex.colors[0], null)).toEqual({ perM2: 105_000, pcs: null, total: null });
  });
  it("harga kosong tidak ditebak", () => {
    expect(pavingEstimate(grass, grass.thick[0], grass.colors[0], 10)).toEqual({ perM2: null, pcs: 75, total: null });
    const [b] = pavingTypes(rows.slice(0, 5));
    expect(pavingEstimate(b, b.thick[0], b.colors[1], 10).total).toBeNull();
  });
  it("pesan WhatsApp lengkap", () => {
    const t = pavingWaText(bata, bata.thick[1], bata.colors[1], 65, true);
    for (const s of ["iklan Google", "Bata 21 × 10,5 cm, tebal 8 cm, merah", "Rp130.000/m²", "65 m² = sekitar 2.860 pcs", "Rp8.450.000", "Lokasi kirim"]) expect(t).toContain(s);
  });
});
