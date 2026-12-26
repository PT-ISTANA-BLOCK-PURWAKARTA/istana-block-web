import { describe, expect, it } from "vitest";
import { letterPdfName, purchaseLetterMail } from "../mail/purchaseLetterMail";

const base = { number: "006/SP-IBP/XII/2026", supplierName: "PT Contoh", contactName: "Budi", items: [{ name: "Semen", quantity: 100, unit: "sak", price: 60000, total: null, note: "PCC" }, { name: "Pasir", quantity: 2.5, unit: "rit", price: null, total: 5000000 }], showPrices: true, neededBy: "2026-12-28", deliveryTo: "Pabrik", paymentDays: 30 };

describe("email surat pesanan", () => {
  it("memuat nomor, barang, harga dan total", () => {
    const m = purchaseLetterMail(base, "PT. Istana Block Purwakarta");
    expect(m.subject).toBe("Surat Pesanan Barang No. 006/SP-IBP/XII/2026 - PT. Istana Block Purwakarta");
    expect(m.body).toContain("1. Semen - 100 sak - @ Rp 60.000 = Rp 6.000.000 (PCC)");
    expect(m.body).toContain("2. Pasir - 2,5 rit - Rp 5.000.000");
    expect(m.body).toContain("Total: Rp 11.000.000");
    expect(m.body).toContain("Dibutuhkan tanggal: Senin, 28 Desember 2026");
  });
  it("harga disembunyikan bila surat tanpa harga", () => {
    const m = purchaseLetterMail({ ...base, showPrices: false }, "IBP");
    expect(m.body).not.toContain("Rp");
    expect(m.body).toContain("ketersediaan barang, harga, dan jadwal");
  });
  it("nama berkas aman", () => expect(letterPdfName("006/SP-IBP/XII/2026")).toBe("Surat Pesanan 006-SP-IBP-XII-2026.pdf"));
});
