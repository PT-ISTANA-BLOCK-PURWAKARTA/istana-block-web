import { describe, expect, it } from "vitest";
import { CATEGORY_ORDER, pickCategory, pickParts } from "@/components/erp/ItemButtonPicker";
import { serviceOptions } from "@/lib/erp/services";

describe("tombol pilih barang invoice (sama dengan app kirim)", () => {
  it("kategori per jenis; Grade B & Reject punya tombol sendiri", () => {
    const cases: [string, string][] = [
      ["Paving Bata 6 cm · Merah", "Paving"], ["Paving Bata 6 cm · Merah (Grade B)", "Grade B"], ["U-Ditch 40×40×120 (Reject)", "Reject"], ["U-Ditch 40×40×120", "U-Ditch"],
      ["Tutup U-Ditch 40×60 HD", "Tutup U-Ditch"], ["Tutup Buis Beton 100×8", "Tutup Buis Beton"], ["Buis Beton 20×100 · Tumbuk", "Buis Beton"], ["Greffel 20×100", "Greffel"],
      ["KS 21 60×14×21", "Kanstin"], ["S (tali air) 40×30×10/18", "Kanstin"], ["Stopper ban 60×16×7/16,5", "Kanstin"], ["Genteng Beton Flat · Hitam", "Genteng Beton"], ["Grass Block 8 cm", "Grass Block"], ["Set U-Ditch 40×60×120 + 2 Cover LD", "Set U-Ditch"],
    ];
    for (const [name, category] of cases) expect([name, pickCategory(name)]).toEqual([name, category]);
    for (const [, category] of cases) expect(CATEGORY_ORDER).toContain(category);
  });
  it("tingkat tombol: Grade B tanpa mutu K, paving biasa K-350", () => {
    expect(pickParts("Paving Bata 6 cm · Merah (Grade B)")).toEqual(["Paving Bata 6 cm", "Merah"]);
    expect(pickParts("Paving Bata 6 cm · Merah")).toEqual(["Paving Bata 6 cm", "Merah", "K-350"]);
    expect(pickParts("Paving Bata 6 cm · Merah · K-300")).toEqual(["Paving Bata 6 cm", "Merah", "K-300"]);
    expect(pickParts("U-Ditch 40×40×120 (Reject)")).toEqual(["U-Ditch 40×40×120"]);
  });
  it("jasa pasang per produk; tidak dobel untuk Grade B", () => {
    const names = serviceOptions(["U-Ditch 30×40×120", "Paving Bata 6 cm · Merah", "Paving Bata 6 cm · Merah (Grade B)", "Tutup U-Ditch 40×40"]).map((s) => s.name);
    expect(names).toContain("Jasa pemasangan U-Ditch 30×40×120");
    expect(names.filter((n) => n.includes("Paving Bata"))).toEqual(["Jasa pemasangan Paving Bata 6 cm"]);
    expect(names).toContain("Ongkos kirim");
    expect(names.some((n) => n.includes("Tutup"))).toBe(false);
  });
});
