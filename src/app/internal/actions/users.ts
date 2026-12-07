"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb, getEnv, schema } from "@/db";
import type { FormState } from "@/components/admin/FormMessage";
import { requireOwner, requireUser } from "@/lib/auth";
import { LoginIdSchema } from "@/lib/login-id";
import { hashPassword, verifyPassword } from "@/lib/password";
import { tempPassword } from "@/lib/tempPassword";
import { FIELD_ROLES, formatPhone, homeFor, normalizePhone, normalizeRoles, safeNext, weakPin, type Role } from "@/lib/roles";
import { SESSION_COOKIE, cookieOptions, signSession } from "@/lib/session";

const Password = z.string().min(6, "Password minimal 6 karakter.").max(200);
const nowDate = () => new Date(Math.floor(Date.now() / 1000) * 1000);

function rolesFrom(form: FormData): Role[] {
  return normalizeRoles(form.getAll("roles").map(String));
}

type Db = Awaited<ReturnType<typeof getDb>>;

/** Validasi peran & sopir terkait. officeLogin = akun punya email/username (boleh peran kantor). */
async function checkRoles(db: Db, roles: Role[], officeLogin: boolean, driverId: string | null, userId?: number): Promise<string | null> {
  if (!roles.length) return "Pilih minimal satu peran.";
  if (!officeLogin && roles.some((r) => !FIELD_ROLES.includes(r))) return "Peran pemilik, situs, dan keuangan butuh akun email/username & password. Untuk akun nomor HP, pilih operasional, gudang, atau sopir.";
  if (roles.includes("sopir")) {
    if (!driverId) return "Pilih data sopir untuk akun berperan sopir.";
    const d = await db.query.drivers.findFirst({ where: eq(schema.drivers.id, driverId) });
    if (!d) return "Data sopir tidak ditemukan.";
    const taken = await db.query.users.findFirst({
      where: userId ? and(eq(schema.users.driverId, driverId), ne(schema.users.id, userId)) : eq(schema.users.driverId, driverId),
    });
    if (taken) return `Sopir ${d.name} sudah terhubung ke akun ${taken.name}.`;
  }
  return null;
}

async function checkPhonePin(db: Db, phoneRaw: unknown, pin: string, userId?: number): Promise<{ phone: string } | { error: string }> {
  const phone = normalizePhone(phoneRaw);
  if (!phone) return { error: "Nomor HP tidak valid. Contoh: 0812 3456 7890." };
  const weak = weakPin(pin);
  if (weak) return { error: weak };
  const taken = await db.query.users.findFirst({ where: userId ? and(eq(schema.users.phone, phone), ne(schema.users.id, userId)) : eq(schema.users.phone, phone) });
  if (taken) return { error: `Nomor ${formatPhone(phone)} sudah dipakai akun ${taken.name}.` };
  return { phone };
}

export async function createUser(_prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const kind = form.get("kind") === "lapangan" ? "lapangan" : "kantor";
  const name = String(form.get("name") ?? "").trim();
  if (name.length < 2 || name.length > 80) return { error: "Nama wajib diisi (2–80 huruf)." };
  const roles = rolesFrom(form);
  const driverId = String(form.get("driverId") ?? "") || null;
  const db = await getDb();

  if (kind === "kantor") {
    const parsed = z.object({ email: LoginIdSchema, password: Password }).safeParse(Object.fromEntries(form));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message };
    const bad = await checkRoles(db, roles, true, roles.includes("sopir") ? driverId : null);
    if (bad) return { error: bad };
    if (await db.query.users.findFirst({ where: eq(schema.users.email, parsed.data.email) })) return { error: "Email atau username sudah terdaftar." };
    await db.insert(schema.users).values({ name, email: parsed.data.email, passwordHash: await hashPassword(parsed.data.password), mustChangePassword: true, roles, driverId: roles.includes("sopir") ? driverId : null });
    revalidatePath("/internal/pengguna");
    return {
      ok: `Akun ${name} (${parsed.data.email}) dibuat. Berikan password sementara di bawah langsung ke yang bersangkutan; saat pertama masuk ia wajib membuat password baru. Password ini tidak ditampilkan lagi.`,
      secret: { label: `Password sementara ${name}`, login: parsed.data.email, value: parsed.data.password },
    };
  }

  const pin = String(form.get("pin") ?? "").trim();
  const pp = await checkPhonePin(db, form.get("phone"), pin);
  if ("error" in pp) return { error: pp.error };
  const bad = await checkRoles(db, roles, false, roles.includes("sopir") ? driverId : null);
  if (bad) return { error: bad };
  await db.insert(schema.users).values({ name, phone: pp.phone, pinHash: await hashPassword(pin), roles, driverId: roles.includes("sopir") ? driverId : null });
  revalidatePath("/internal/pengguna");
  return { ok: `Akun ${name} dibuat. Ia masuk ke Operasional dengan nomor ${formatPhone(pp.phone)} dan PIN yang Anda berikan.` };
}

export async function updateUserRoles(id: number, _prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const roles = rolesFrom(form);
  if (id === me.id && !roles.includes("owner")) return { error: "Peran pemilik tidak bisa dilepas dari akun sendiri." };
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
  if (!user) return { error: "Pengguna tidak ditemukan." };
  const driverId = roles.includes("sopir") ? String(form.get("driverId") ?? "") || null : null;
  const bad = await checkRoles(db, roles, !!user.email, driverId, id);
  if (bad) return { error: bad };
  // Jangan ubah updatedAt agar sesi pengguna tetap berlaku; peran dibaca ulang di setiap request.
  await db.update(schema.users).set({ roles, driverId, updatedAt: user.updatedAt }).where(eq(schema.users.id, id));
  revalidatePath("/internal/pengguna");
  return { ok: `Peran ${user.name} diperbarui.` };
}

/** Pemilik mengatur jabatan tampil & jabatan tanda tangan akun (kosong = mengikuti peran). */
export async function updateUserTitles(id: number, _prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const jobTitle = String(form.get("jobTitle") ?? "").trim().slice(0, 80);
  const signTitle = String(form.get("signTitle") ?? "").trim().slice(0, 80);
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
  if (!user) return { error: "Akun tidak ditemukan." };
  await db.update(schema.users).set({ jobTitle, signTitle }).where(eq(schema.users.id, id));
  revalidatePath("/internal/pengguna");
  return { ok: `Jabatan ${user.name} disimpan${jobTitle || signTitle ? "" : " (mengikuti peran)"}.` };
}

/**
 * Pemilik mengganti email / username login akun kantor. Password, peran & sesi tetap (sesi memakai id akun);
 * berikutnya akun ini masuk dengan email/username yang baru.
 */
export async function updateUserLogin(id: number, _prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
  if (!user) return { error: "Akun tidak ditemukan." };
  if (!user.email) return { error: "Akun ini masuk dengan nomor HP + PIN, tidak memakai email/username." };
  const parsed = z.object({ email: LoginIdSchema }).safeParse({ email: form.get("email") });
  if (!parsed.success) return { error: "Email atau username tidak valid. Username: huruf kecil, angka, titik, garis bawah, atau tanda hubung (2–64 huruf), tanpa spasi." };
  const next = parsed.data.email;
  if (next === user.email.toLowerCase()) return { ok: `Email/username ${user.name} tidak berubah.` };
  const taken = await db.query.users.findFirst({ where: and(eq(schema.users.email, next), ne(schema.users.id, id)) });
  if (taken) return { error: `“${next}” sudah dipakai akun ${taken.name}.` };
  await db.update(schema.users).set({ email: next, updatedAt: nowDate() }).where(eq(schema.users.id, id));
  await db.delete(schema.loginAttempts).where(eq(schema.loginAttempts.key, `email:${user.email.toLowerCase()}`));
  revalidatePath("/internal/pengguna");
  return { ok: `${user.name} sekarang masuk dengan “${next}” (sebelumnya ${user.email}). Password tidak berubah.` };
}

/**
 * Pemilik mengatur ulang password staf: sistem membuat password SEMENTARA yang diberikan ke staf itu.
 * Semua sesi staf itu keluar, dan saat masuk ia wajib membuat password baru sendiri.
 */
export async function resetUserPassword(id: number, _prev: FormState, _form: FormData): Promise<FormState> {
  const me = await requireOwner();
  if (id === me.id) return { error: "Ganti password Anda sendiri lewat Akun saya." };
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
  if (!user?.email) return { error: "Akun ini tidak memakai email/username." };
  const temp = tempPassword();
  await db.update(schema.users).set({ passwordHash: await hashPassword(temp), mustChangePassword: true, updatedAt: nowDate() }).where(eq(schema.users.id, id));
  await db.delete(schema.loginAttempts).where(eq(schema.loginAttempts.key, `email:${user.email.toLowerCase()}`));
  revalidatePath("/internal/pengguna");
  return {
    ok: `Password sementara ${user.name} (${user.email}) dibuat. Berikan langsung ke yang bersangkutan; saat masuk ia wajib membuat password baru. Password ini tidak ditampilkan lagi.`,
    secret: { label: `Password sementara ${user.name}`, login: user.email, value: temp },
  };
}

/** Pemilik memberi atau mengatur ulang nomor HP + PIN akun lapangan; sesi lama akun itu berakhir. */
export async function setUserPin(id: number, _prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
  if (!user) return { error: "Pengguna tidak ditemukan." };
  const roles = normalizeRoles(user.roles);
  if (!roles.some((r) => FIELD_ROLES.includes(r))) return { error: "Beri dulu peran operasional, gudang, atau sopir. Nomor HP & PIN hanya untuk aplikasi Operasional." };
  const pin = String(form.get("pin") ?? "").trim();
  const pp = await checkPhonePin(db, form.get("phone") || user.phone, pin, id);
  if ("error" in pp) return { error: pp.error };
  await db.update(schema.users).set({ phone: pp.phone, pinHash: await hashPassword(pin), updatedAt: nowDate() }).where(eq(schema.users.id, id));
  await db.delete(schema.loginAttempts).where(eq(schema.loginAttempts.key, `pin:${pp.phone}`));
  revalidatePath("/internal/pengguna");
  return { ok: `PIN ${user.name} diatur (nomor ${formatPhone(pp.phone)}). Berikan PIN-nya langsung, jangan lewat grup chat.` };
}

/** Cabut akses nomor HP + PIN dari akun yang juga punya email. */
export async function removeUserPin(id: number) {
  await requireOwner();
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
  if (!user?.email) return;
  await db.update(schema.users).set({ phone: null, pinHash: null, updatedAt: user.updatedAt }).where(eq(schema.users.id, id));
  revalidatePath("/internal/pengguna");
}

export async function deleteUser(id: number) {
  const me = await requireOwner();
  if (me.id === id) return; // tidak bisa menghapus akun sendiri
  const db = await getDb();
  await db.delete(schema.users).where(eq(schema.users.id, id));
  revalidatePath("/internal/pengguna");
}

async function renewSession(userId: number, via: "pw" | "pin") {
  const env = await getEnv();
  const token = await signSession({ sub: String(userId), via }, env.AUTH_SECRET);
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions());
}

export async function changePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser("/internal", { allowTempPassword: true });
  const current = String(form.get("current") ?? "");
  const next = Password.safeParse(form.get("next"));
  if (!next.success) return { error: next.error.issues[0]?.message };
  if (next.data !== form.get("confirm")) return { error: "Konfirmasi password tidak sama." };
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, me.id) });
  if (!user?.passwordHash || !(await verifyPassword(current, user.passwordHash))) return { error: "Password saat ini salah." };
  if (await verifyPassword(next.data, user.passwordHash)) return { error: "Password baru harus berbeda dari password sementara/lama." };
  // updatedAt dipakai sebagai penanda: sesi lain yang dibuat sebelum ini otomatis keluar.
  await db.update(schema.users).set({ passwordHash: await hashPassword(next.data), mustChangePassword: false, updatedAt: nowDate() }).where(eq(schema.users.id, me.id));
  await renewSession(me.id, me.via);
  return { ok: "Password diganti. Sesi di perangkat lain sudah dikeluarkan." };
}

/**
 * Membuat password baru setelah masuk dengan password sementara (tanpa mengetik ulang password sementara:
 * sesi barusan sudah membuktikannya). Setelah berhasil lanjut ke halaman tujuan.
 */
export async function setNewPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser("/internal", { allowTempPassword: true });
  const next = Password.safeParse(form.get("next"));
  if (!next.success) return { error: next.error.issues[0]?.message };
  if (next.data !== form.get("confirm")) return { error: "Konfirmasi password tidak sama." };
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, me.id) });
  if (!user) return { error: "Akun tidak ditemukan." };
  if (user.passwordHash && (await verifyPassword(next.data, user.passwordHash))) return { error: "Password baru harus berbeda dari password sementara." };
  await db.update(schema.users).set({ passwordHash: await hashPassword(next.data), mustChangePassword: false, updatedAt: nowDate() }).where(eq(schema.users.id, me.id));
  await renewSession(me.id, me.via);
  const dest = safeNext(form.get("dest"), me.allRoles) ?? homeFor(me.allRoles) ?? "/internal";
  redirect(dest);
}

/** Staf lapangan mengganti PIN sendiri. */
export async function changePin(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser("/operasional/masuk");
  const current = String(form.get("current") ?? "").trim();
  const next = String(form.get("next") ?? "").trim();
  const weak = weakPin(next);
  if (weak) return { error: weak };
  if (next !== String(form.get("confirm") ?? "").trim()) return { error: "Ulangi PIN baru dengan angka yang sama." };
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, me.id) });
  if (!user?.pinHash || !(await verifyPassword(current, user.pinHash))) return { error: "PIN saat ini salah." };
  await db.update(schema.users).set({ pinHash: await hashPassword(next), updatedAt: nowDate() }).where(eq(schema.users.id, me.id));
  await renewSession(me.id, me.via);
  return { ok: "PIN diganti. Sesi di HP lain sudah dikeluarkan." };
}

export async function updateProfile(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireUser();
  const name = String(form.get("name") ?? "").trim();
  if (name.length < 2) return { error: "Nama minimal 2 huruf." };
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, me.id) });
  if (!user) return { error: "Akun tidak ditemukan." };
  // Jangan ubah updatedAt agar sesi tetap berlaku.
  await db.update(schema.users).set({ name, updatedAt: user.updatedAt }).where(eq(schema.users.id, me.id));
  revalidatePath("/", "layout");
  return { ok: "Nama diperbarui." };
}

/**
 * Tanda tangan pengguna diatur pemilik di Pengguna & peran (seperti app.kirimistanablock.com: "Unggah foto tanda tangan",
 * latar putih dihapus di peramban; bisa juga digambar). Isian `data` = PNG data URL, maks 2 MB; `hapus` = "1" menghapus.
 * Dipakai di invoice, surat jalan, slip gaji, dan formulir QC.
 */
export async function setUserSignature(id: number, _prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { deleteImage, saveImage, UploadError } = await import("@/lib/media");
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
  if (!user) return { error: "Pengguna tidak ditemukan." };
  if (form.get("hapus") === "1") {
    await db.update(schema.users).set({ signatureKey: null }).where(eq(schema.users.id, id));
    await deleteImage(user.signatureKey).catch(() => undefined);
    revalidatePath("/internal/pengguna");
    return { ok: `Tanda tangan ${user.name} dihapus.` };
  }
  const raw = String(form.get("data") ?? "").replace(/^data:image\/png;base64,/, "").trim();
  if (raw.length < 100) return { error: "Pilih foto tanda tangan atau gambar dulu di kotak." };
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
  } catch {
    return { error: "Gambar tanda tangan tidak valid." };
  }
  if (bytes.length > 2 * 1024 * 1024) return { error: "Ukuran tanda tangan maksimal 2 MB." };
  if (!(bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)) return { error: "Tanda tangan harus berformat PNG." };
  let key: string | null;
  try {
    key = await saveImage(new File([bytes as BlobPart], "tanda-tangan.png", { type: "image/png" }), "ttd");
  } catch (e) {
    if (e instanceof UploadError) return { error: e.message };
    throw e;
  }
  if (!key) return { error: "Gambar tanda tangan kosong." };
  await db.update(schema.users).set({ signatureKey: key, updatedAt: nowDate() }).where(eq(schema.users.id, id));
  await deleteImage(user.signatureKey).catch(() => undefined);
  revalidatePath("/internal/pengguna");
  return { ok: `Tanda tangan ${user.name} tersimpan.` };
}
