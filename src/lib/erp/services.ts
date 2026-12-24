// Jasa (bukan barang stok) di invoice & penawaran — sama dengan app kirim (15/12/2026):
// jasa pemasangan per produk paving / grass block / kanstin / U-Ditch, plus ongkos kirim & ongkos bongkar.
export type ServicePick = { name: string; unit: string };

export const FIXED_SERVICES: ServicePick[] = [
  { name: "Jasa pemasangan kanstin", unit: "m" },
  { name: "Jasa pemasangan paving", unit: "m²" },
  // Pekerjaan tanah & dasar paving (pemilik 20/12/2026, sama dengan app kirim).
  { name: "Jasa pengupasan tanah", unit: "LS" },
  { name: "Jasa pemasangan paving — base course", unit: "mobil" },
  { name: "Jasa buang tanah", unit: "mobil" },
  { name: "Ongkos kirim", unit: "rit" },
  { name: "Ongkos bongkar", unit: "rit" },
  // Charge ke pelanggan (pemilik 24/12/2026, sama dengan app kirim): bukan barang.
  { name: "Charge salah muat", unit: "kali" },
  { name: "Charge retur barang", unit: "kali" },
];

const KANSTIN = /^(ks\s*\d|kanstin|s \(tali air\)|stopper ban)/i;
const VARIANT = /\((grade b|reject)\)/i;

/** Baris jasa / ongkos: tidak masuk PO, surat jalan, maupun stok. */
export const isServiceName = (name: string) => /^jasa\b|^ongkos\b|ongkir|^charge\b/i.test(name.trim());

/** Daftar jasa dari nama barang stok: paving & grass block per model/ukuran (m²), kanstin & U-Ditch per ukuran (m). */
export function serviceOptions(stockNames: string[]): ServicePick[] {
  const seen = new Set<string>();
  const out: ServicePick[] = [];
  for (const raw of stockNames) {
    const name = raw.trim();
    if (!name || VARIANT.test(name)) continue;
    let product: string | null = null, unit = "m";
    if (/^paving\b|^grass block\b/i.test(name)) { product = name.split(" · ")[0]; unit = "m²"; }
    else if (KANSTIN.test(name)) product = /^kanstin/i.test(name) ? name : `Kanstin ${name}`;
    else if (/^u-?ditch\s+\d/i.test(name)) product = name;
    if (!product) continue;
    const label = `Jasa pemasangan ${product}`;
    if (seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase());
    out.push({ name: label, unit });
  }
  return [...FIXED_SERVICES, ...out];
}
