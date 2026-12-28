import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, getEnv, schema } from "@/db";
import { can, canOpen, canWrite, effectiveRoles, homeFor, MODULE_WRITE, moduleOf, normalizeRoles, SALES_HOME, salesOnly, type ModuleKey, type Perm, type Role, type Via } from "./roles";
import { SESSION_COOKIE, verifySession } from "./session";

export type CurrentUser = {
  id: number;
  email: string | null;
  phone: string | null;
  name: string;
  /** Peran yang berlaku untuk sesi ini (sesi PIN hanya membawa peran lapangan). */
  roles: Role[];
  /** Semua peran akun, apa pun cara masuknya. */
  allRoles: Role[];
  via: Via;
  driverId: string | null;
  /** Masuk dengan password sementara: harus membuat password baru dulu (lihat /internal/ganti-password). */
  mustChangePassword: boolean;
};

/** Ambil pengguna yang sedang login, atau null. Selalu cek ke database. */
export async function getCurrentAdmin(): Promise<CurrentUser | null> {
  const env = await getEnv();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token, env.AUTH_SECRET);
  if (!session) return null;
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, Number(session.sub)) });
  if (!user) return null;
  // Token yang dibuat sebelum password/PIN diganti dianggap tidak berlaku.
  const changedAt = Math.floor(user.updatedAt.getTime() / 1000);
  if (session.iat && session.iat < changedAt) return null;
  // Cara masuk yang sudah dicabut (password atau PIN dihapus pemilik) ikut mengakhiri sesinya.
  if (session.via === "pin" ? !user.pinHash || !user.phone : !user.passwordHash || !user.email) return null;
  const allRoles = normalizeRoles(user.roles);
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    name: user.name,
    roles: effectiveRoles(allRoles, session.via),
    allRoles,
    via: session.via,
    driverId: user.driverId,
    mustChangePassword: session.via === "pw" && Boolean(user.mustChangePassword),
  };
}

function denied(user: CurrentUser): never {
  redirect(homeFor(user.roles) ?? "/internal?e=akses");
}

/** Halaman membuat password baru untuk akun yang masih memakai password sementara. */
export const CHANGE_PASSWORD_PATH = "/internal/ganti-password";

/**
 * Wajib login (peran apa pun). Akun dengan password sementara diarahkan membuat password baru dulu,
 * kecuali `allowTempPassword` (dipakai halaman & aksi ganti password itu sendiri).
 */
export async function requireUser(login = "/internal", { allowTempPassword = false } = {}) {
  const user = await getCurrentAdmin();
  if (!user) redirect(login);
  if (user.mustChangePassword && !allowTempPassword) redirect(CHANGE_PASSWORD_PATH);
  return user;
}

/**
 * Wajib dipanggil di setiap halaman dan server action sebuah aplikasi.
 * Belum login → halaman masuk aplikasi itu. Masuk dengan PIN tapi membuka aplikasi kantor →
 * diminta masuk dengan email. Tanpa akses → aplikasi yang memang boleh dibuka.
 */
export async function requireModule(module: ModuleKey) {
  const mod = moduleOf(module);
  const user = await requireUser(mod.login);
  if (!canOpen(user.roles, module)) {
    if (user.via === "pin" && canOpen(user.allRoles, module)) redirect(`${mod.login}?e=email`);
    denied(user);
  }
  // Peran Penjualan: seluruh Keuangan tertutup kecuali halaman & aksi yang memakai requireSales*.
  if (module === "keuangan" && salesOnly(user.roles)) redirect(`${SALES_HOME}?e=penjualan`);
  return user;
}

/** Dokumen penjualan di Keuangan (penawaran, invoice, DO, surat jalan): peran Penjualan atau siapa pun yang boleh membuka Keuangan. */
export async function requireSales() {
  const user = await requireUser(moduleOf("keuangan").login);
  return salesOnly(user.roles) ? user : requireModule("keuangan");
}

/** Aplikasi situs (/situs). */
export async function requireAdmin() {
  return requireModule("web");
}

/** Hanya pemilik (masuk dengan email): kelola pengguna & peran. */
export async function requireOwner() {
  const user = await requireUser();
  if (!user.roles.includes("owner")) denied(user);
  return user;
}

/** Boleh membuka salah satu dari beberapa aplikasi (mis. data pelanggan dipakai keuangan & operasional). */
export async function requireAnyModule(...modules: ModuleKey[]) {
  const user = await requireUser();
  if (!modules.some((m) => canOpen(user.roles, m))) denied(user);
  return user;
}

/** Wajib punya salah satu izin aksi (dipakai server action & halaman di aplikasi operasional). */
export async function requirePerm(...perms: Perm[]) {
  const user = await requireUser("/operasional/masuk");
  if (!perms.some((p) => can(user.roles, p))) denied(user);
  return user;
}

/**
 * Bagian Anak Perusahaan: boleh membuka aplikasinya DAN punya salah satu izin bagian itu
 * (Ekspedisi: ekspedisi/keuangan; Proyek U-Ditch: uditch/keuangan). Dibuka lewat URL langsung pun tetap ditolak.
 */
export async function requireAnak(...perms: Perm[]) {
  const user = await requireModule("anak");
  if (!perms.some((p) => can(user.roles, p)) && !can(user.roles, "lihat_anak")) denied(user);
  return user;
}

/* ---------------------------------------------------------------------------------------------
 * Versi "ubah data" untuk SERVER ACTION. Halaman memakai requireModule/requirePerm/requireAnak (boleh melihat);
 * aksi simpan/ubah/hapus memakai versi *Write di bawah, sehingga akun hanya-lihat (pimpinan di Keuangan,
 * Situs, Anak Perusahaan; keputusan pemilik 07/12) ditolak dengan pesan, bukan diam-diam mengubah data.
 * ------------------------------------------------------------------------------------------- */

/** Akun hanya-lihat mencoba mengubah data: kembali ke beranda aplikasi dengan pesan "hanya bisa melihat". */
function readOnlyDenied(module: ModuleKey): never {
  redirect(`${moduleOf(module).href}?e=lihat`);
}

/** Aksi di aplikasi: boleh membuka DAN boleh mengubah. `allow` = izin tulis tambahan (mis. "penawaran"). */
export async function requireModuleWrite(module: ModuleKey, opts: { allow?: Perm[] } = {}) {
  const user = await requireModule(module);
  if (![...MODULE_WRITE[module], ...(opts.allow ?? [])].some((p) => canWrite(user.roles, p))) readOnlyDenied(module);
  return user;
}

/** Aksi dokumen penjualan. `allow` = izin tulis tambahan (mis. "penawaran" untuk pimpinan). */
export async function requireSalesWrite(opts: { allow?: Perm[] } = {}) {
  const user = await requireSales();
  if (!(["keuangan", "jual", ...(opts.allow ?? [])] as Perm[]).some((p) => canWrite(user.roles, p))) readOnlyDenied("keuangan");
  return user;
}

export async function requireAdminWrite() {
  return requireModuleWrite("web");
}

export async function requireAnyModuleWrite(...modules: ModuleKey[]) {
  const user = await requireAnyModule(...modules);
  if (!modules.some((m) => MODULE_WRITE[m].some((p) => canWrite(user.roles, p)))) readOnlyDenied(modules[0]);
  return user;
}

export async function requirePermWrite(...perms: Perm[]) {
  const user = await requirePerm(...perms);
  if (!perms.some((p) => canWrite(user.roles, p))) readOnlyDenied("operasional");
  return user;
}

export async function requireAnakWrite(...perms: Perm[]) {
  const user = await requireAnak(...perms);
  if (!perms.some((p) => canWrite(user.roles, p))) readOnlyDenied("anak");
  return user;
}

/** Label akun untuk tampilan: email atau nomor HP. */
export function userHandle(u: { email: string | null; phone: string | null }) {
  if (u.email) return u.email;
  if (!u.phone) return "";
  const local = u.phone.startsWith("62") ? `0${u.phone.slice(2)}` : u.phone;
  return local.replace(/^(\d{4})(\d{4})(\d+)$/, "$1-$2-$3");
}
