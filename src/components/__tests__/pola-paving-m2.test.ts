import { describe, expect, it } from "vitest";
import { PAVING_CATALOG } from "@/lib/paving/catalog";
import { compute, decodeState, detailLines, PRODUCTS, type CalcState } from "../PatternCalculator";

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

describe("tebal 8 cm hanya untuk Bata", () => {
  it("hanya Truepave/Bata punya pilihan 8 cm", () => {
    expect(PRODUCTS.truepave.tebal).toEqual([6, 8]);
    expect(PAVING_CATALOG.truepave.tebalCm).toEqual([6, 8]);
    for (const id of ["hexagon", "fp21", "fp30", "grass"] as const) {
      expect(PRODUCTS[id].tebal).toEqual([6]);
      expect(PAVING_CATALOG[id].tebalCm).toEqual([6]);
    }
  });

  it("tautan lama hexagon tebal 8 dibuka sebagai 6 cm", () => {
    expect(decodeState({ jenis: "hexagon", tebal: "8" }).tebal).toBe(6);
    expect(decodeState({ jenis: "truepave", tebal: "8" }).tebal).toBe(8);
  });
});
