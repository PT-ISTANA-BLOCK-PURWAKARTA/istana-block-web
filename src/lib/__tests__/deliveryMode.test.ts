import { describe, expect, it } from "vitest";
import { deliveryModeOf, externalDriverOf, parseDeliveryMode, PICKUP_TAG, RENTAL_TAG } from "../erp/deliveryMode";
import { isServiceName } from "../erp/services";

describe("jenis surat jalan dari invoice (Buat PO & sopir)", () => {
  it("membaca jenis dari form", () => {
    expect(parseDeliveryMode("ambil")).toBe("ambil");
    expect(parseDeliveryMode("sewa")).toBe("sewa");
    expect(parseDeliveryMode("kirim")).toBe("kirim");
    expect(parseDeliveryMode("lain")).toBe("kirim");
    expect(parseDeliveryMode(null)).toBe("kirim");
  });

  it("mengenali diambil tamu & sewa mobil dari catatan surat jalan", () => {
    expect(deliveryModeOf(`${PICKUP_TAG} · plat T 8149 AH`)).toBe("ambil");
    expect(deliveryModeOf(PICKUP_TAG)).toBe("ambil");
    expect(deliveryModeOf(`${RENTAL_TAG} · sopir Asep · plat T 1234 AB · hati-hati`)).toBe("sewa");
    expect(deliveryModeOf("Bongkar di gudang belakang")).toBe("kirim");
    expect(deliveryModeOf("")).toBe("kirim");
    expect(deliveryModeOf(null)).toBe("kirim");
  });

  it("membaca sopir & plat luar untuk cetakan surat jalan", () => {
    expect(externalDriverOf(`${RENTAL_TAG} · sopir Pak Dadang · plat T 1234 AB`)).toEqual({ driverName: "Pak Dadang", plate: "T 1234 AB" });
    expect(externalDriverOf(`${RENTAL_TAG} · plat T 1234 AB · titip ke satpam`)).toEqual({ driverName: null, plate: "T 1234 AB" });
    expect(externalDriverOf(`${RENTAL_TAG} · sopir Asep · catatan plat nanti`)).toEqual({ driverName: "Asep", plate: null });
    expect(externalDriverOf(`${PICKUP_TAG} · plat T 8149 AH`)).toEqual({ driverName: null, plate: "T 8149 AH" });
    expect(externalDriverOf(PICKUP_TAG)).toEqual({ driverName: null, plate: null });
    expect(externalDriverOf("sopir Budi · plat T 1 X")).toEqual({ driverName: null, plate: null });
  });

  it("baris jasa / ongkos tidak ikut dimuat", () => {
    expect(isServiceName("JASA BONGKAR")).toBe(true);
    expect(isServiceName("Jasa pemasangan paving")).toBe(true);
    expect(isServiceName("Ongkos kirim")).toBe(true);
    expect(isServiceName("ONGKIR PURWAKARTA")).toBe(true);
    expect(isServiceName("PAVING BATA 6CM HIJAU")).toBe(false);
    expect(isServiceName("Kanstin 60x30x14")).toBe(false);
  });
});
