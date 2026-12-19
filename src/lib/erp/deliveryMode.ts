// Jenis pengiriman surat jalan dari invoice — sama dengan tombol "Buat PO & sopir" di app kirim (19/12/2026):
// dikirim sopir kita (jadi tugas sopir), diambil tamu, atau kita sewa mobil (keduanya tanpa tugas sopir, langsung selesai).
// Penanda disimpan di awal catatan surat jalan (ops_deliveries.note), seperti "DIAMBIL TAMU" sejak 12/12/2026.

export type DeliveryMode = "kirim" | "ambil" | "sewa";

export const PICKUP_TAG = "DIAMBIL TAMU";
export const RENTAL_TAG = "SEWA MOBIL";

export const DELIVERY_MODE_LABEL: Record<DeliveryMode, string> = { kirim: "dikirim sopir", ambil: "diambil tamu", sewa: "sewa mobil" };

export const parseDeliveryMode = (value: unknown): DeliveryMode => (value === "ambil" || value === "sewa" ? value : "kirim");

/** Jenis surat jalan dari catatannya: "DIAMBIL TAMU …" / "SEWA MOBIL …"; selain itu dikirim sopir kita. */
export function deliveryModeOf(note: string | null | undefined): DeliveryMode {
  const text = (note ?? "").trimStart().toUpperCase();
  if (text.startsWith(RENTAL_TAG)) return "sewa";
  if (text.startsWith(PICKUP_TAG)) return "ambil";
  return "kirim";
}

/**
 * Sopir & plat luar (sewa mobil / diambil tamu) yang ditulis "Buat PO & sopir" tepat setelah penanda:
 * "SEWA MOBIL · sopir Asep · plat T 1234 AB · catatan…" — untuk kolom "Nama Sopir & Nomor Polisi" di cetakan surat jalan.
 */
export function externalDriverOf(note: string | null | undefined): { driverName: string | null; plate: string | null } {
  if (deliveryModeOf(note) === "kirim") return { driverName: null, plate: null };
  const [first, second] = (note ?? "").split(" · ").slice(1);
  const driverName = first?.startsWith("sopir ") ? first.slice(6).trim() || null : null;
  const platePart = first?.startsWith("plat ") ? first : driverName && second?.startsWith("plat ") ? second : undefined;
  return { driverName, plate: platePart ? platePart.slice(5).trim() || null : null };
}
