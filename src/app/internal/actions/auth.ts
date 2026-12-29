"use server";
import { CHANGE_PASSWORD_PATH } from "@/lib/auth";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { getDb, getEnv, schema } from "@/db";
import { escapeLike, isValidLoginId, normalizeLoginId } from "@/lib/login-id";
import { hashPassword, isLegacyHash, verifyPassword } from "@/lib/password";
import { canOpen, effectiveRoles, MODULES, moduleHome, moduleOf, normalizePhone, normalizeRoles, safeNext, type ModuleKey } from "@/lib/roles";
import { SESSION_COOKIE, cookieOptions, signSession } from "@/lib/session";

const WINDOW = 15 * 60; // detik
const MAX_FAILS_IP = 10; // per alamat IP (semua cara masuk)
const MAX_FAILS_ACCOUNT = 5; // per email / nomor HP

export type LoginState = { error?: string } | undefined;

type Db = Awaited<ReturnType<typeof getDb>>;

async function clientIp() {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "lokal";
}

/** Sisa menit penguncian untuk kunci-kunci ini, atau 0 bila boleh mencoba. */
async function lockedFor(db: Db, keys: [string, number][], now: number) {
  let wait = 0;
  for (const [key, max] of keys) {
    const a = await db.query.loginAttempts.findFirst({ where: eq(schema.loginAttempts.key, key) });
    if (a && now - a.windowStart < WINDOW && a.count >= max) wait = Math.max(wait, Math.ceil((WINDOW - (now - a.windowStart)) / 60));
  }
  return wait;
}

async function recordFail(db: Db, keys: string[], now: number) {
  for (const key of keys) {
    const a = await db.query.loginAttempts.findFirst({ where: eq(schema.loginAttempts.key, key) });
    const fresh = !a || now - a.windowStart >= WINDOW;
    await db
      .insert(schema.loginAttempts)
      .values({ key, count: 1, windowStart: now })
      .onConflictDoUpdate({ target: schema.loginAttempts.key, set: fresh ? { count: 1, windowStart: now } : { count: sql`${schema.loginAttempts.count} + 1` } });
  }
}

async function startSession(userId: number, via: "pw" | "pin") {
  const env = await getEnv();
  const token = await signSession({ sub: String(userId), via }, env.AUTH_SECRET);
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions());
}

const SERVER_NOT_READY = "Server belum siap: kunci AUTH_SECRET belum dipasang atau kurang dari 32 karakter.";

/** Masuk dengan email atau username + password ke satu aplikasi (situs, keuangan, atau operasional untuk pemilik/admin). */
export async function loginEmail(module: ModuleKey, _prev: LoginState, form: FormData): Promise<LoginState> {
  const identifier = normalizeLoginId(form.get("email") ?? form.get("identifier"));
  const password = String(form.get("password") ?? "");
  if (!identifier || !password) return { error: "Email/username dan password wajib diisi." };
  if (!isValidLoginId(identifier)) return { error: "Masukkan email atau username yang valid." };

  const db = await getDb();
  const now = Math.floor(Date.now() / 1000);
  const ipKey = `login:${await clientIp()}`;
  const accKey = `email:${identifier}`;
  const wait = await lockedFor(db, [[ipKey, MAX_FAILS_IP], [accKey, MAX_FAILS_ACCOUNT]], now);
  if (wait) return { error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${wait} menit.` };

  // Cari kecocokan persis (email penuh atau akun username murni).
  // Bila belum ketemu dan input berupa username (tanpa @), cocokkan juga bagian sebelum @ dari akun email yang unik.
  let user = await db.query.users.findFirst({ where: eq(schema.users.email, identifier) });
  if (!user && !identifier.includes("@")) {
    const prefix = `${escapeLike(identifier)}@%`;
    const matches = await db
      .select()
      .from(schema.users)
      .where(sql`lower(${schema.users.email}) LIKE ${prefix} ESCAPE '\\'`);
    const exactLocal = matches.filter((u) => (u.email ?? "").trim().toLowerCase().startsWith(`${identifier}@`));
    if (exactLocal.length === 1) user = exactLocal[0];
  }

  const ok = user?.passwordHash ? await verifyPassword(password, user.passwordHash) : false;
  if (!ok || !user) {
    await recordFail(db, [ipKey, accKey], now);
    return { error: "Email/username atau password salah." };
  }

  const roles = normalizeRoles(user.roles);
  const mod = moduleOf(module);
  if (!canOpen(roles, module)) return { error: `Akun ini tidak punya akses ke aplikasi ${mod.label}. Kembali ke halaman awal untuk memilih aplikasi lain.` };

  await db.delete(schema.loginAttempts).where(eq(schema.loginAttempts.key, accKey));
  try {
    await startSession(user.id, "pw");
  } catch {
    return { error: SERVER_NOT_READY };
  }
  const dest = safeNext(form.get("next"), roles) ?? moduleHome(roles, module);
  // Password sementara (baru dibuat/diatur ulang pemilik): buat password baru dulu, lalu lanjut ke tujuan.
  if (user.mustChangePassword) redirect(`${CHANGE_PASSWORD_PATH}?next=${encodeURIComponent(dest)}`);
  redirect(dest);
}

/** Masuk aplikasi Operasional (gudang, staf lapangan) atau Sopir dengan nomor HP + PIN. PIN baru selalu 6 angka; PIN lama dari app kirim boleh 4–6 angka. */
export async function loginPin(module: ModuleKey, _prev: LoginState, form: FormData): Promise<LoginState> {
  const phone = normalizePhone(form.get("phone"));
  const pin = String(form.get("pin") ?? "").trim();
  if (!phone) return { error: "Nomor HP tidak valid. Contoh: 0812 3456 7890." };
  if (!/^\d{4,6}$/.test(pin)) return { error: "PIN terdiri dari 4–6 angka." };

  const db = await getDb();
  const now = Math.floor(Date.now() / 1000);
  const ipKey = `login:${await clientIp()}`;
  const accKey = `pin:${phone}`;
  const wait = await lockedFor(db, [[ipKey, MAX_FAILS_IP], [accKey, MAX_FAILS_ACCOUNT]], now);
  if (wait) return { error: `Terlalu banyak percobaan. Coba lagi dalam ${wait} menit, atau minta admin mengatur ulang PIN Anda.` };

  const user = await db.query.users.findFirst({ where: eq(schema.users.phone, phone) });
  const ok = user?.pinHash ? await verifyPassword(pin, user.pinHash) : false;
  if (!ok || !user) {
    await recordFail(db, [ipKey, accKey], now);
    return { error: "Nomor HP atau PIN salah." };
  }

  const roles = effectiveRoles(normalizeRoles(user.roles), "pin");
  // Salah pintu (sopir lewat Operasional atau sebaliknya) → tetap masuk, langsung ke aplikasi PIN yang memang boleh dibuka.
  const target = canOpen(roles, module) ? module : MODULES.find((m) => m.pin && canOpen(roles, m.key))?.key;
  if (!target) return { error: "Akun ini belum diberi peran operasional, gudang, atau sopir. Minta pemilik mengatur perannya." };

  await db.delete(schema.loginAttempts).where(eq(schema.loginAttempts.key, accKey));
  // PIN format lama disimpan ulang dengan format sekarang; updatedAt tetap supaya sesi lain tidak ikut keluar.
  if (user.pinHash && isLegacyHash(user.pinHash)) {
    await db.update(schema.users).set({ pinHash: await hashPassword(pin), updatedAt: user.updatedAt }).where(eq(schema.users.id, user.id));
  }
  try {
    await startSession(user.id, "pin");
  } catch {
    return { error: SERVER_NOT_READY };
  }
  redirect((target === module ? safeNext(form.get("next"), roles) : null) ?? moduleHome(roles, target));
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/internal");
}
