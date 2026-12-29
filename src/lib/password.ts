// Hash password dengan PBKDF2-SHA256 lewat WebCrypto (native di Cloudflare Workers,
// jauh lebih ringan CPU daripada bcrypt versi JavaScript).
// Format: pbkdf2$<iterasi>$<salt base64>$<hash base64>
const ITERATIONS = 100_000; // batas maksimum PBKDF2 di Workers
const enc = new TextEncoder();

function toB64(buf: ArrayBuffer | Uint8Array) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function fromB64(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256);
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const bits = await derive(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${toB64(salt)}$${toB64(bits)}`;
}

/** PIN sopir dari aplikasi paling lama: "<salt hex>:<scrypt hex>" (N=16384, r=8, p=1, 32 byte; salt dipakai sebagai teks). */
const LEGACY_SCRYPT = /^([0-9a-f]{32}):([0-9a-f]{64})$/;

export function isLegacyHash(stored: string) {
  return LEGACY_SCRYPT.test(stored);
}

async function verifyLegacy(password: string, stored: string) {
  const [, salt, hex] = stored.match(LEGACY_SCRYPT)!;
  const { scrypt, timingSafeEqual } = await import("node:crypto");
  const actual = await new Promise<Uint8Array>((resolve, reject) => scrypt(password, salt, 32, (e, key) => (e ? reject(e) : resolve(new Uint8Array(key)))));
  return timingSafeEqual(actual, Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16)));
}

export async function verifyPassword(password: string, stored: string) {
  if (isLegacyHash(stored)) return verifyLegacy(password, stored);
  const [scheme, iter, saltB64, hashB64] = stored.split("$");
  if (scheme !== "pbkdf2" || !iter || !saltB64 || !hashB64) return false;
  const bits = new Uint8Array(await derive(password, fromB64(saltB64), Number(iter)));
  const expected = fromB64(hashB64);
  if (bits.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < bits.length; i++) diff |= bits[i] ^ expected[i];
  return diff === 0;
}
