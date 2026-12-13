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
    { jenis: "truepave", motif: "taburan", shares: [136 / 160, 16 / 160, 8 / 160] },
    { jenis: "truepave", motif: "tulang-jalur", shares: [0.5, 0.25, 0.25] },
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

describe("pola kombinasi bata + ubin", () => {
  const bata = PAVING_CATALOG.truepave.labelPcsPerM2;
  const u21 = PAVING_CATALOG.fp21.labelPcsPerM2;
  const u30 = PAVING_CATALOG.fp30.labelPcsPerM2;
  it("ubin bingkai bata: luas 4/9 ubin, 4/9 bata, 1/9 potongan; pcs per keping dari isi per m² masing-masing", () => {
    const st = { ...decodeState({ jenis: "truepave", motif: "kombi-ubin-bingkai", warna: "NNN" }), mode: "luas" as const, luas: "90", cad: 0 };
    const r = compute(st);
    expect(r.per).toHaveLength(3);
    expect(r.per.map((x) => x.piece?.name)).toEqual(["Bata", "Ubin 21", "Bata potong ½"]);
    expect(r.per[0].m2).toBeCloseTo(40, 6);
    expect(r.per[1].m2).toBeCloseTo(40, 6);
    expect(r.per[2].m2).toBeCloseTo(10, 6);
    expect(r.per[0].pcs).toBe(Math.ceil(40 * bata - 1e-6));
    expect(r.per[1].pcs).toBe(Math.ceil(40 * u21 - 1e-6));
    expect(r.per[2].pcs).toBe(Math.ceil(10 * 2 * bata - 1e-6));
    expect(r.total).toBe(r.per.reduce((a, b) => a + b.pcs, 0));
    const txt = detailLines(st, r).join("\n");
    expect(txt).toContain("Ubin 21 Abu Natural");
    expect(txt).toContain("keping (dari");
  });
  it("acak 3 ukuran: tanpa celah/tumpang, luas dijumlah = satuan", () => {
    const u = unitOf("truepave", "kombi-acak");
    const sum = u.tiles.reduce((a, t) => a + t.w * t.h, 0);
    expect(sum).toBeCloseTo(u.w * u.h, 6);
    expect(new Set(u.tiles.map((t) => t.r))).toEqual(new Set([0, 1, 2]));
  });
  it("baris bata, ubin 21 & 30: tiga keping, isi per m² ubin 30 dipakai", () => {
    const st = { ...decodeState({ jenis: "truepave", motif: "kombi-baris" }), mode: "luas" as const, luas: "100", cad: 0 };
    const r = compute(st);
    expect(r.per.map((x) => x.piece?.name)).toEqual(["Bata", "Ubin 21", "Ubin 30"]);
    expect(r.per.reduce((a, b) => a + b.m2, 0)).toBeCloseTo(100, 6);
    expect(r.per[2].pcs).toBe(Math.ceil(r.per[2].m2 * u30 - 1e-6));
  });
  it("kombinasi hanya tebal 6 cm; tautan tebal 8 dibuka 6", () => {
    expect(decodeState({ jenis: "truepave", motif: "kombi-baris", tebal: "8" }).tebal).toBe(6);
    expect(decodeState({ jenis: "truepave", motif: "bata", tebal: "8" }).tebal).toBe(8);
  });
});

describe("Grass Block model 3-2-3", () => {
  it("delapan lubang persegi berbaris 3-2-3 dan dua lekuk tepi", () => {
    expect(grassHoleRects(45, 30)).toHaveLength(8);
    expect(grassOpenings(45, 30)).toHaveLength(10);
  });
});
