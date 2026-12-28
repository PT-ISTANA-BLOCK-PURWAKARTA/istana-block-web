import { describe, expect, it } from "vitest";
import { sandEdits, sandHistory } from "@/lib/ops/shared/sand";

describe("riwayat ubah hasil uji lumpur", () => {
  it("daftar tetap apa adanya; {} dari impor lama & null = belum pernah diubah", () => {
    expect(sandHistory([{ at: 1 }])).toEqual([{ at: 1 }]);
    expect(sandHistory({} as never)).toEqual([]);
    expect(sandHistory(null)).toEqual([]);
  });

  it("riwayat dari app kirim (at ISO, by nama, before) tetap terbaca", () => {
    const [e] = sandEdits([{ at: "2026-10-20T08:59:09.273Z", by: "QC", reason: "salah baca", before: { readingUnit: "ml", sandHeightCm: 73, siltHeightCm: 2, siltPercent: 2.67, decision: "diterima" } }]);
    expect(e).toMatchObject({ at: 1792486749, by: null, byName: "QC", old: { sandHeight: 73, siltHeight: 2, siltPercent: 2.67 } });
  });

  it("riwayat web sendiri tidak berubah", () => {
    const web = { at: 5, by: 3, reason: "x", old: { readingUnit: "cm", sandHeight: 1, siltHeight: 2, siltPercent: 3, decision: null } };
    expect(sandEdits([web])).toEqual([{ ...web, byName: null }]);
    expect(sandEdits({})).toEqual([]);
  });
});
