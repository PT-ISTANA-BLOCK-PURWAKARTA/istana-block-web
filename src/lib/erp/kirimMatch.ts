// Kiriman invoice di app kirim (app.kirimistanablock.com) dicocokkan ke baris invoice web — tanpa akses database, supaya bisa dites.
export type KirimItem = { name: string; unit?: string; quantity: number };
export type KirimShipment = { orderId: number; poNumber: string; createdAt?: string; items: { index: number; quantity: number }[] };

export const normName = (s: string | null | undefined) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Jumlah yang sudah dikirim app kirim per baris invoice web. null = ada barang yang tidak bisa dicocokkan
 * (invoice diubah di salah satu aplikasi): sisanya tidak boleh ditebak, jadi pengiriman baru tidak ditawarkan.
 */
export function shippedPerLine(items: { name: string }[], kirimItems: KirimItem[], shipments: KirimShipment[]): number[] | null {
  const out = items.map(() => 0);
  for (const s of shipments) for (const row of s.items ?? []) {
    if (!(Number(row.quantity) > 0)) continue;
    const name = normName(kirimItems[row.index]?.name);
    if (!name) return null;
    let i = normName(items[row.index]?.name) === name ? row.index : -1;
    if (i < 0) {
      const same = items.flatMap((it, idx) => (normName(it.name) === name ? [idx] : []));
      if (same.length !== 1) return null;
      i = same[0];
    }
    out[i] += Number(row.quantity);
  }
  return out;
}

/** Status PO app kirim → label yang sama dengan app kirim. */
export const kirimStatusLabel = (s: string | null | undefined) =>
  s === "cancelled" ? "batal" : s === "delivered" ? "terkirim" : s === "in_delivery" ? "di jalan" : s === "delayed" ? "tertunda" : s ? "proses" : "-";

/** Nomor surat jalan app kirim: IN-IB-0001331 → SJ-IB-0001331, kiriman ke-2 dst. diberi akhiran -2. */
export const kirimNoteNumber = (invoiceNumber: string, trip: number) => `${invoiceNumber.replace(/^IN-/, "SJ-")}${trip > 1 ? `-${trip}` : ""}`;
