import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { suggestedPrice } from "@/lib/erp/uditchPrice";

describe("saran harga U-Ditch di invoice", () => {
  const sizes = ["30×30", "30×40", "40×40", "40×50", "40×60", "50×50", "50×60", "50×70", "60×60", "60×70", "60×80", "80×80"].map((s) => `U-Ditch ${s}×120`);
  it("sama dengan kolom Profit 80% app kirim (dibulatkan ke atas ke ribuan)", () =>
    expect(sizes.map((s) => suggestedPrice(s))).toEqual([181, 215, 267, 304, 336, 394, 439, 482, 501, 545, 589, 699].map((k) => k * 1000)));
  it("profit 90% = harga di situs", () => expect(suggestedPrice(sizes[0], 90)).toBe(191_000));
  it("tanpa saran untuk Reject, tutup, set & barang lain", () => {
    for (const n of ["U-Ditch 30×30×120 (Reject)", "Tutup U-Ditch 30×60 HD", "Set U-Ditch 30×30×120 + 2 Cover LD", "U-Ditch 90×90×120", "Paving 8 cm"]) expect(suggestedPrice(n)).toBeUndefined();
  });
});
