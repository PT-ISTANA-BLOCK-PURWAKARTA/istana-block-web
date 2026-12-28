import { describe, expect, it, vi } from "vitest";
import type { StrengthTestRow } from "@/lib/ops/qc";
vi.mock("server-only", () => ({}));
import { qcRecap } from "@/lib/ops/qc";
import { FORM_BY_CODE } from "@/lib/ops/shared/isoForms";

const test = (id: string, date: string, isRnd: boolean, passed: boolean[]) =>
  ({ id, reportDate: date, companyName: "", concreteGrade: "K-350", notes: "", reviewStatus: "menunggu", leaderSignedAt: null, isRnd, samples: passed.map((p, i) => ({ id: `${id}${i}`, sampleName: "Paving Bata", strength: p ? 400 : 100, target: 350, ageDays: 28, passed: p })) }) as unknown as StrengthTestRow;

describe("uji tekan R&D terpisah dari regular", () => {
  const recap = qcRecap([], [test("a", "2026-10-05", false, [true, true]), test("b", "2026-11-06", true, [false, false, true])], [], { from: "2026-10-01", to: "2026-11-30" });
  it("tidak dihitung di angka rekap, dicantumkan di daftar sendiri", () => {
    expect(recap.strength).toMatchObject({ reports: 1, samples: 2, passed: 2, failed: 0 });
    expect(recap.strengthProducts).toHaveLength(1);
    expect(recap.rnd).toMatchObject([{ id: "b", samples: 3, passed: 1, failed: 2, products: "Paving Bata" }]);
  });
  it("uji R&D saja tidak menggugurkan jadwal uji bulanan", () => expect(recap.missingStrengthMonths).toEqual(["November 2026"]));
  it("F-IB-04 punya kolom R&D", () => expect(FORM_BY_CODE["F-IB-04"].columns.map((c) => c.key)).toContain("rnd"));
});
