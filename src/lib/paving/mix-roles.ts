/**
 * Pembagian warna motif campur acak yang mengelompok (abstrak / kamuflase), dipakai kalkulator 2D/3D
 * (PatternCalculator) dan engine lahan dinamis (legacy/patterns) agar kedua tampilan sama persis.
 *
 * Cara: tiap blok diberi nilai acak berbenih tetap, nilai dihaluskan beberapa kali dengan rata-rata
 * tetangganya (kisi bersambung di tepi satuan, jadi pola tersambung saat diulang), lalu blok diurutkan
 * menurut nilai dan dibagi dengan JUMLAH PASTI per peran. Karena jumlah pasti, persen warna (dan m² per
 * warna di hasil) tetap tepat. Nilai rendah -> aksen 1, tengah -> warna dasar, tinggi -> aksen 2, sehingga
 * kedua aksen membentuk bercak terpisah yang dikelilingi warna dasar.
 */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Tetangga pada kisi berselang (baris ganjil bergeser ½): susun bata dan hexagon "odd-r"; urutan baris demi baris. */
export function staggerNeighbours(rows: number, cols: number) {
  return (i: number) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const at = (rr: number, cc: number) => mod(rr, rows) * cols + mod(cc, cols);
    const d = r % 2 === 0 ? -1 : 1;
    return [at(r, c - 1), at(r, c + 1), at(r - 1, c), at(r - 1, c + d), at(r + 1, c), at(r + 1, c + d)];
  };
}

/**
 * Peran tiap blok (0 = dasar, 1 = aksen 1, 2 = aksen 2) dengan jumlah pasti counts[peran].
 * passes = berapa kali dihaluskan: 1 -> bercak kecil (campur acak abstrak), 3+ -> bercak besar (kamuflase).
 */
export function clusterRoles(counts: readonly number[], nb: (i: number) => number[], seed: number, passes: number): number[] {
  const n = counts.reduce((a, b) => a + b, 0);
  const r = rng(seed);
  let v = Array.from({ length: n }, () => r());
  for (let p = 0; p < passes; p++) {
    v = v.map((x, i) => {
      const ns = nb(i);
      return (x + ns.reduce((a, j) => a + v[j], 0)) / (1 + ns.length);
    });
  }
  const order = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  // Urutan pita nilai: aksen 1 (rendah), dasar (tengah), aksen 2 (tinggi); peran tanpa jatah dilewati.
  const bands = [1, 0, 2].filter((role) => role < counts.length);
  const roles = new Array<number>(n).fill(0);
  let k = 0;
  for (const role of bands) for (let m = 0; m < counts[role]; m++) roles[order[k++][1]] = role;
  return roles;
}

/** Acak murni berbenih tetap (Fisher-Yates) dengan jumlah pasti per peran, untuk campur acak tanpa pengelompokan. */
export function shuffleRoles(counts: readonly number[], seed: number): number[] {
  const out: number[] = [];
  counts.forEach((c, role) => {
    for (let i = 0; i < c; i++) out.push(role);
  });
  const r = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
