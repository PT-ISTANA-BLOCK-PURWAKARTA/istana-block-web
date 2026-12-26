import { describe, expect, it } from "vitest";
import { invoiceRefs, invoiceStanding } from "@/lib/erp/invoiceStanding";

describe("invoice jadi & piutang (pemilik 26/12/2026)", () => {
  it("belum dibayar dan belum dikirim → belum jadi", () => expect(invoiceStanding({ status: "draft", paidAmount: null }, 1000, false)).toEqual({ state: "calon", receivable: 0 }));
  it("sudah DP, belum dikirim → jadi, bukan piutang", () => expect(invoiceStanding({ status: "dp", paidAmount: 300 }, 1000, false)).toEqual({ state: "jadi", receivable: 0 }));
  it("dikirim tanpa DP → jadi & piutang penuh", () => expect(invoiceStanding({ status: "draft", paidAmount: null }, 1000, true)).toEqual({ state: "jadi", receivable: 1000 }));
  it("dikirim dengan DP → piutang sisanya", () => expect(invoiceStanding({ status: "dp", paidAmount: 300 }, 1000, true)).toEqual({ state: "jadi", receivable: 700 }));
  it("lunas → tidak ada piutang", () => expect(invoiceStanding({ status: "lunas", paidAmount: 1000 }, 1000, true)).toEqual({ state: "jadi", receivable: 0 }));
  it("batal tidak dihitung", () => expect(invoiceStanding({ status: "batal", paidAmount: 500 }, 1000, true)).toEqual({ state: "batal", receivable: 0 }));
  it("nomor invoice dari catatan surat jalan", () => expect(invoiceRefs("Faktur IN-IB-0001329 dan IN-IB-0001331")).toEqual(["IN-IB-0001329", "IN-IB-0001331"]));
});
