/**
 * Password sementara yang mudah dibacakan & diketik di HP:
 * hanya huruf kecil dan angka, tanpa karakter yang mirip satu sama lain
 * (dari pasangan 0/o, 1/l/i, 2/z, 5/s, 6/b, 9/g/q salah satunya dibuang; tanpa huruf besar).
 */
export const TEMP_PASSWORD_CHARS = "acdefhjkmnprtuvwxy34678";
export const TEMP_PASSWORD_LENGTH = 12;

/** Password sementara acak (rejection sampling, tanpa bias modulo). */
export function tempPassword(length = TEMP_PASSWORD_LENGTH): string {
  const chars = TEMP_PASSWORD_CHARS;
  const limit = 256 - (256 % chars.length);
  let out = "";
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (b < limit) out += chars[b % chars.length];
      if (out.length === length) break;
    }
  }
  return out;
}
