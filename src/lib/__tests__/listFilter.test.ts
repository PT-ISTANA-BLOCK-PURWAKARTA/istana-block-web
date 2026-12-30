import { describe, expect, it } from "vitest";
import { filterAging, hits, type Aging } from "@/lib/erp/listFilter";

const doc = (id: string, contactId: string, contactName: string, open: number, overdue: number) => ({ id, number: `IN-${id}`, date: "2026-12-01", dueDate: "2026-12-10", contactId, contactName, total: open, paid: 0, open, overdue });
const a1 = doc("1", "a", "PT Alam", 100, 0), a2 = doc("2", "a", "PT Alam", 50, 45), b1 = doc("3", "b", "CV Batu", 30, 120);
const ag: Aging = {
  docs: [a1, a2, b1],
  contacts: [{ id: "a", name: "PT Alam", buckets: [100, 0, 50, 0, 0], total: 150, docs: [a1, a2] }, { id: "b", name: "CV Batu", buckets: [0, 0, 0, 0, 30], total: 30, docs: [b1] }],
  totals: [100, 0, 50, 0, 30], grand: 180,
};

describe("penyaringan daftar", () => {
  it("tanpa filter: angka laporan tidak berubah", () => expect(filterAging(ag, { q: "  " })).toBe(ag));
  it("cari nama: semua faktur kontak itu, jumlah dihitung ulang", () => {
    const r = filterAging(ag, { q: "alam" });
    expect([r.grand, r.docs.length, r.totals]).toEqual([150, 2, [100, 0, 50, 0, 0]]);
  });
  it("cari nomor: hanya faktur itu", () => expect(filterAging(ag, { q: "in-2" })).toMatchObject({ grand: 50, contacts: [{ id: "a", total: 50 }] }));
  it("umur: lewat tempo dan > 90 hari", () => {
    expect(filterAging(ag, { age: "lewat" }).grand).toBe(80);
    expect(filterAging(ag, { age: "lama" }).contacts.map((c) => c.id)).toEqual(["b"]);
    expect(filterAging(ag, { age: "lama", q: "alam" }).grand).toBe(0);
  });
  it("hits: kosong cocok semua, null aman", () => { expect(hits("", null)).toBe(true); expect(hits("x", null, "aXb")).toBe(true); expect(hits("z", null)).toBe(false); });
});
