import { describe, expect, it } from "vitest";
import { evaluateSample } from "@/lib/ops/shared/strength";
import { strengthTables, strengthTitle, type StrengthDoc } from "@/lib/ops/shared/strengthDoc";

const sample = (id: string, maxLoadKn: number) => {
  const s = { id, position: 0, sampleName: "PAVING BATA 8", batchCode: "Mixing 5", madeAt: "2026-12-22", testedAt: "2026-12-29", weightKg: 4.01, areaCm2: 220.5, maxLoadKn };
  return { ...s, ...evaluateSample("K-350", s) };
};
const test: StrengthDoc = { id: "t1", reportDate: "2026-12-29", companyName: "Tryout SNI", address: "", concreteGrade: "K-350", addressedTo: "", composition: [], notes: "", isRnd: false, labSignedByName: null, leaderSignedByName: null, samples: [sample("a", 1009), sample("b", 200)] };
const heads = (detail: boolean) => strengthTables(test, detail).samples.columns.map((c) => c.header);

describe("Excel uji kuat tekan", () => {
  it("judul memakai tanggal Indonesia", () => expect(strengthTitle(test)).toBe("Uji Kuat Tekan 29-12-2026 Tryout SNI"));
  it("target & hasil hanya muncul bila Rincian dicentang", () => {
    expect(heads(false).join()).not.toMatch(/TARGET|HASIL/);
    expect(heads(true).slice(-2)).toEqual(["TARGET UMUR (kg/cm²)", "HASIL"]);
  });
  it("jumlah sel sama dengan jumlah kolom di semua tabel", () => {
    for (const detail of [false, true]) for (const t of Object.values(strengthTables(test, detail))) for (const r of t.rows) expect(r).toHaveLength(t.columns.length);
  });
  it("nilai sama dengan dokumen cetak", () => {
    const [ok, bad] = strengthTables(test, true).samples.rows;
    expect(ok[9]).toMatchObject({ value: 466.62 });
    expect(ok[10]).toMatchObject({ value: 213.82 });
    expect(ok[11]).toMatchObject({ value: "MEMENUHI" });
    expect(bad[11]).toMatchObject({ value: "BELUM" });
  });
});
