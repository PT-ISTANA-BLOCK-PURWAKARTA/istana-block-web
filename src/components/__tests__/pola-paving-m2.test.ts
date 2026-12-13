import { describe, expect, it } from "vitest";
import { PAVING_CATALOG } from "@/lib/paving/catalog";
import { unitOf as legacyUnitOf } from "@/lib/paving/legacy";
import { grassHoleRects, grassOpenings } from "@/lib/paving/render/grass-holes";
import { compute, decodeState, detailLines, PRODUCTS, roleCounts, unitOf, type CalcState } from "../PatternCalculator";

const base = (over: Partial<CalcState>): CalcState => ({
  ...decodeState({}),
  mode: "luas",
  luas: "70",
  cad: 10,
  ...over,
});

describe("kalkulator pola paving: kebutuhan per m²", () => {
  it("satu warna: seluruh luas jatuh ke warna itu", () => {
    const r = compute(base({ jenis: "hexagon", motif: "polos", warna: ["N", "N", "N"] }));
    expect(r.per).toHaveLength(1);
    expect(r.per[0].m2).toBeCloseTo(70);
  });

  it("dua & tiga warna: m² per warna dijumlah = luas, pcs dari isi per m² katalog", () => {
    for (const st of [
      base({ jenis: "hexagon", motif: "garis", warna: ["N", "M", "H"] }),
      base({ jenis: "truepave", motif: "anyaman", warna: ["N", "M", "H"] }),
    ]) {
      const r = compute(st);
      const sum = r.per.reduce((a, b) => a + b.m2, 0);
      expect(sum).toBeCloseTo(70, 9);
      for (const x of r.per) expect(x.pcs).toBe(Math.ceil(70 * r.P.pcs * 1.1 * x.share - 1e-9));
    }
  });

  it("Hexagon Garis 70 m²: Abu 52,5 m² & Merah 17,5 m², tampil di rincian WA", () => {
    const st = base({ jenis: "hexagon", motif: "garis", warna: ["N", "M", "H"] });
    const r = compute(st);
    const lines = detailLines(st, r).join("\n");
    expect(lines).toContain("Abu Natural (75%): 52,5 m² · 1.560 pcs");
    expect(lines).toContain("Merah (25%): 17,5 m² · 520 pcs");
    expect(lines).toContain("Total paving: 70 m² · 2.079 pcs");
  });
});

describe("tebal 8 cm hanya untuk Bata & Grass Block", () => {
  it("Bata dan Grass Block 6 & 8 cm; Hexagon & Fullpave hanya 6 cm", () => {
    for (const id of ["truepave", "grass"] as const) {
      expect(PRODUCTS[id].tebal).toEqual([6, 8]);
      expect(PAVING_CATALOG[id].tebalCm).toEqual([6, 8]);
    }
    for (const id of ["hexagon", "fp21", "fp30"] as const) {
      expect(PRODUCTS[id].tebal).toEqual([6]);
      expect(PAVING_CATALOG[id].tebalCm).toEqual([6]);
    }
  });

  it("tautan lama hexagon tebal 8 dibuka sebagai 6 cm", () => {
    expect(decodeState({ jenis: "hexagon", tebal: "8" }).tebal).toBe(6);
    expect(decodeState({ jenis: "truepave", tebal: "8" }).tebal).toBe(8);
    expect(decodeState({ jenis: "grass", tebal: "8" }).tebal).toBe(8);
  });
});

describe("motif campur acak baru: m² per warna tetap tepat", () => {
  const cases = [
    { jenis: "truepave", motif: "campur-acak", shares: [0.5, 0.3, 0.2] },
    { jenis: "truepave", motif: "tulang-campur", shares: [43 / 72, 18 / 72, 11 / 72] },
    { jenis: "hexagon", motif: "kamuflase", shares: [115 / 256, 90 / 256, 51 / 256] },
  ] as const;
  for (const c of cases) {
    it(`${c.jenis}/${c.motif}: 3 warna sesuai jumlah pasti, 2D (komponen) = engine lahan dinamis (legacy)`, () => {
      const st = { ...decodeState({ jenis: c.jenis, motif: c.motif, warna: "NMH" }), mode: "luas" as const, luas: "100" };
      expect(st.motif).toBe(c.motif);
      const r = compute(st);
      expect(r.per.map((x) => x.c)).toEqual(["N", "M", "H"]);
      r.per.forEach((x, i) => expect(x.share).toBeCloseTo(c.shares[i], 9));
      expect(r.per.reduce((a, b) => a + b.m2, 0)).toBeCloseTo(100, 9);
      const a = unitOf(c.jenis, c.motif);
      const b = legacyUnitOf(c.jenis, c.motif);
      expect(b.tiles.map((t) => t.r)).toEqual(a.tiles.map((t) => t.r));
      expect(roleCounts(a)).toEqual(roleCounts(b));
    });
  }
  it("dua warna: aksen disamakan -> tergabung, jumlah tetap luas", () => {
    const st = { ...decodeState({ jenis: "hexagon", motif: "kamuflase", warna: "NMM" }), mode: "luas" as const, luas: "40" };
    const r = compute(st);
    expect(r.per).toHaveLength(2);
    expect(r.per.reduce((a, b) => a + b.m2, 0)).toBeCloseTo(40, 9);
  });
});

describe("Grass Block model 3-2-3", () => {
  it("delapan lubang persegi berbaris 3-2-3 dan dua lekuk tepi", () => {
    expect(grassHoleRects(45, 30)).toHaveLength(8);
    expect(grassOpenings(45, 30)).toHaveLength(10);
  });
});
