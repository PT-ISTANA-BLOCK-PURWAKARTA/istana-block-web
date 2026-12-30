import "server-only";
// Saran harga U-Ditch saat membuat invoice = kolom "Profit 80%" halaman Harga produk app kirim (pemilik 30/12/2026).
// Rumus app kirim: (berat × biaya beton per kg + wiremesh) + lain-lain 10%, lalu profit. Angka biaya per 16/11/2026;
// bila Harga produk di app kirim diubah, samakan di sini. Hanya di server: yang dikirim ke form cuma harga sarannya.
const PER_KG = 436;
const OTHER_PCT = 10;
export const SUGGEST_PROFIT = 80;
/** ukuran → [berat kg, wiremesh Rp] */
const COST: Record<string, [number, number]> = {
  "30×30×120": [163.3, 20_000], "30×40×120": [196.1, 23_000], "40×40×120": [248.6, 26_000], "40×50×120": [284.8, 29_000],
  "40×60×120": [314.9, 32_000], "50×50×120": [373.8, 36_000], "50×60×120": [416, 40_000], "50×70×120": [456.8, 44_000],
  "60×60×120": [472, 47_000], "60×70×120": [513.5, 51_000], "60×80×120": [553.6, 56_000], "80×80×120": [653.7, 68_000],
};

/** Harga saran per unit (dibulatkan ke atas ke ribuan); bukan U-Ditch baku / Reject / tutup / set = tanpa saran. */
export function suggestedPrice(name: string, profit = SUGGEST_PROFIT): number | undefined {
  const m = name.trim().match(/^u-?ditch\s+(\d+)\s*[×x]\s*(\d+)\s*[×x]\s*(\d+)$/i);
  const cost = m && COST[`${m[1]}×${m[2]}×${m[3]}`];
  if (!cost) return undefined;
  return Math.ceil(((cost[0] * PER_KG + cost[1]) * (1 + OTHER_PCT / 100) * (1 + profit / 100)) / 1000) * 1000;
}
