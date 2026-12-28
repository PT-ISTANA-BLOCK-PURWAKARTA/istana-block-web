import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { remainingLines } from "@/lib/erp/invoiceStanding";
import { kirimNoteNumber, shippedPerLine } from "@/lib/erp/kirimMatch";

const items = [{ name: "PAVING Bata 8 cm", unit: "m²", quantity: 3000 }, { name: "KANSTIN KS 30", unit: "pcs", quantity: 300 }, { name: "Ongkos kirim", unit: "rit", quantity: 2 }];
const trip = (orderId: number, ...rows: [number, number][]) => ({ orderId, poNumber: `PO-${orderId}`, items: rows.map(([index, quantity]) => ({ index, quantity })) });

describe("kiriman app kirim di invoice web", () => {
  it("sisa = invoice − surat jalan web − app kirim, tanpa jasa", () => {
    const sent = shippedPerLine(items, items, [trip(1, [0, 75]), trip(2, [0, 70], [1, 100])])!;
    expect(sent).toEqual([145, 100, 0]);
    expect(remainingLines(items, [55, 0, 0], sent).map((r) => r.left)).toEqual([2800, 200]);
  });
  it("tidak pernah minus bila muatan melebihi invoice", () => {
    expect(remainingLines(items, [0, 200], [0, 150]).map((r) => r.left)).toEqual([3000, 0]);
  });
  it("urutan baris berubah: dicocokkan lewat nama", () => {
    expect(shippedPerLine([items[1], items[0]], items, [trip(1, [0, 75])])).toEqual([0, 75]);
  });
  it("barang tidak cocok / nama ganda: sisa tidak ditebak", () => {
    expect(shippedPerLine([{ name: "Genteng" }], items, [trip(1, [0, 75])])).toBeNull();
    expect(shippedPerLine([{ name: "x" }, items[1], items[1]], [items[1]], [trip(1, [0, 5])])).toBeNull();
    expect(shippedPerLine(items, items, [trip(1, [9, 5])])).toBeNull();
  });
  it("nomor surat jalan sama dengan app kirim", () => {
    expect([kirimNoteNumber("IN-IB-0001331", 1), kirimNoteNumber("IN-IB-0001331", 2)]).toEqual(["SJ-IB-0001331", "SJ-IB-0001331-2"]);
  });
  it("database app kirim hanya dibaca", () => {
    const src = readFileSync("src/lib/erp/kirimTrips.ts", "utf8");
    const queries = [...src.matchAll(/prepare\(\s*["'`]([^"`]+)/g)].map((m) => m[1]);
    expect(queries.length).toBeGreaterThan(5);
    for (const q of queries) expect(q).toMatch(/^select /i);
    expect(src).not.toMatch(/\.exec\(|\.run\(/);
  });
});
