/** Peran pengguna, izin per aksi, dan aplikasi yang boleh dibuka. Dipakai di server dan klien (tanpa import server). */

export const ROLES = ["owner", "web", "keuangan", "operasional", "gudang", "sopir", "qc", "mandor", "satpam", "manajer_qc", "pimpinan", "ekspedisi", "absensi", "qcbeton", "tutup_buku", "uditch", "penjualan"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_SHORT: Record<Role, string> = {
  owner: "Super admin",
  web: "Situs",
  keuangan: "Keuangan",
  operasional: "Operasional",
  gudang: "Gudang",
  sopir: "Sopir",
  qc: "QC",
  mandor: "Mandor",
  satpam: "Satpam",
  manajer_qc: "Manajer QC",
  pimpinan: "Pimpinan",
  ekspedisi: "PIC Kendaraan",
  absensi: "Absensi",
  qcbeton: "QC Beton",
  tutup_buku: "Tutup Buku",
  uditch: "U-Ditch",
  penjualan: "Penjualan",
};

/** Penjelasan singkat di halaman pengguna. */
export const ROLE_LABEL: Record<Role, string> = {
  owner: "Super admin: semua aplikasi dan kelola pengguna",
  web: "Situs: produk, harga, artikel, halaman",
  keuangan: "Keuangan: faktur, penerimaan, pembelian, kas, laporan (tanpa Anak Perusahaan & Situs)",
  operasional: "Operasional: pesanan (PO), jadwal kirim, surat jalan, pelanggan, armada, lacak truk",
  gudang: "Gudang: stok, hasil produksi, penyesuaian, muat & berangkatkan truk",
  sopir: "Sopir: tugas antar miliknya, konfirmasi terkirim dengan foto, bagikan lokasi",
  qc: "QC: mix desain, catatan harian, uji kuat tekan, uji lumpur pasir, nilai mutu bahan, hasil produksi paving",
  mandor: "Mandor: hasil produksi precast, tandai sudah dimuat, absen piket",
  satpam: "Satpam: catat barang masuk, uji lumpur pasir, tandai sudah dimuat, absen piket",
  manajer_qc: "Manajer QC: ACC catatan & uji kuat tekan (tanda tangan Diperiksa), template mix desain",
  pimpinan: "Pimpinan: melihat semua (operasional, keuangan, anak perusahaan, situs) tanpa mengubah; boleh input orderan & penawaran, tanda tangan dokumen",
  ekspedisi: "PIC Kendaraan (Ekspedisi): hanya area Ekspedisi di Anak Perusahaan — biaya armada, invoice angkutan, Dana & Piutang Cepi, kasbon sopir",
  absensi: "Absensi: PIC absensi pekerja, lihat hasil produksi & stok",
  qcbeton: "QC Beton: mix desain & uji mutu beton, waktu terbuang, hasil produksi precast, stok opname, kalender, form ISO",
  tutup_buku: "Tutup Buku: menutup & membuka kembali periode akuntansi (beri hanya ke beberapa orang; gabungkan dengan peran Keuangan)",
  uditch: "U-Ditch (Lina): hanya area Proyek U-Ditch di Anak Perusahaan — Operational U-Ditch, Invoice U-Ditch, Surat Jalan IBN; terpisah dari keuangan IB",
  penjualan: "Penjualan: hanya penawaran, invoice (termasuk pembayarannya), DO & surat jalan di Keuangan; tidak bisa membuka buku besar, kas & bank, pembelian, atau laporan",
};

/**
 * Peran yang boleh masuk dengan nomor HP + PIN (staf lapangan). Sesi PIN hanya membuka aplikasi
 * operasional; peran kantor (pemilik, situs, keuangan) selalu lewat email + password.
 */
export const FIELD_ROLES: readonly Role[] = ["operasional", "gudang", "sopir", "qc", "mandor", "satpam", "absensi", "qcbeton"];

/**
 * Akun lapangan yang WAJIB sedang piket sebelum mencatat (barang masuk, uji pasir, sudah dimuat, produksi, form ISO).
 * Pemilik dan peran operasional tidak diwajibkan.
 */
export function needsShift(roles: readonly Role[]) {
  if (roles.includes("owner") || roles.includes("operasional")) return false;
  return roles.includes("satpam") || roles.includes("mandor");
}

/**
 * Izin per aksi.
 * - web: aplikasi situs /situs
 * - keuangan: seluruh aplikasi keuangan /akuntansi (termasuk nilai rupiah persediaan & faktur)
 * - lihat_ops: membuka /operasional (hanya baca bila tak punya izin lain)
 * - pesanan: membuat/mengubah pesanan & data pelanggan
 * - pengiriman: menjadwalkan surat jalan, armada, sopir, menandai terkirim/batal
 * - muat: menandai truk berangkat (barang keluar gudang)
 * - stok: hasil produksi, penyesuaian & saldo awal stok
 * - lacak: melihat posisi truk di peta
 * - antar: tugas antar milik sopir sendiri (tandai terkirim, bagikan lokasi)
 * - qc: input QC (mix desain, catatan harian, uji kuat tekan) & template
 * - setujui_qc: ACC catatan harian & uji kuat tekan (TTD "Diperiksa")
 * - ttd_pimpinan: tanda tangan "Mengetahui" pimpinan di uji kuat tekan
 * - uji_pasir: memulai/mengisi uji lumpur pasir; lihat_uji_pasir: melihat hasilnya
 * - barang_masuk: mencatat barang masuk di gerbang; lihat_barang_masuk: melihat daftarnya
 * - nilai_mutu / nilai_kirim / nilai_harga: menilai bahan baku (tier QC / kecepatan kirim / harga)
 * - produksi_lapangan: mengisi hasil produksi lapangan (mandor precast, QC paving, kantor keduanya)
 * - kalender: melihat kalender rapat/training; kalender_kelola: membuat acara, mengisi hasil rapat, melihat rekap piket
 * - laporan: laporan pimpinan harian/mingguan/bulanan
 * - iso: rekap & form ISO (F-IB)
 * - piket: absen piket; selesaikan: menyelesaikan PO/pengiriman dari kantor
 * - keamanan: log aktivitas & backup (khusus pemilik)
 * - rekap_pelanggan: Rekap Pelanggan (impor/ekspor Excel, penilaian pembeli); guard rute app live = superadmin/admin
 * - opname: stok opname (hitung fisik -> penyesuaian selisih); cat_genteng: konversi genteng natural -> warna
 * - spesifikasi_produk: kelola spesifikasi & berat produk (membaca untuk form produksi tidak butuh izin ini)
 * - ttd_sekretaris: TTD tingkat pertama uji lumpur (Sekretaris); tingkat Manager = setujui_qc, Pimpinan = ttd_pimpinan
 * - ekspedisi: PIC Kendaraan, mencatat biaya armada & melihat data armada/sopir/Dana & Piutang Cepi (setara peran ekspedisi app live)
 * - lihat_produksi: melihat hasil & target produksi tanpa mengisi (peran absensi app live)
 * - insiden: Lapor Insiden (F-IB-18) dari HP; absensi_pekerja: absensi pekerja harian (PIC absensi & kantor)
 * - qc_beton: halaman QC Beton (mix desain & uji mutu beton precast/genteng, waktu terbuang); pemilik & operasional ikut
 * - tutup_buku: menutup & membuka kembali periode akuntansi (kunci transaksi). Hanya pemilik & pengguna yang diberi peran Tutup Buku.
 * - lihat_keuangan / lihat_web / lihat_anak: membuka Keuangan / Situs / Anak Perusahaan HANYA untuk melihat (aksi simpan ditolak, lihat lib/auth.ts)
 * - penawaran: membuat & mengubah surat penawaran (juga untuk pimpinan yang keuangannya hanya-lihat)
 * - uditch: Proyek U-Ditch (CV. Istana Bangun Nusantara) di Anak Perusahaan: Operational U-Ditch, Invoice U-Ditch, Surat Jalan IBN.
 *   Pembukuannya terpisah dari keuangan IB; peran U-Ditch (Lina) tidak bisa membuka aplikasi lain.
 * - jual: dokumen penjualan di Keuangan (penawaran, invoice & pembayarannya, DO, surat jalan). Tanpa izin "keuangan" / "lihat_keuangan",
 *   bagian Keuangan lain tertutup (requireModule menolak; halaman & aksi penjualan memakai requireSales / requireSalesWrite).
 */
export const PERMS = [
  "web", "keuangan", "lihat_ops", "pesanan", "pengiriman", "muat", "stok", "lacak", "antar",
  "qc", "setujui_qc", "ttd_pimpinan", "uji_pasir", "lihat_uji_pasir", "barang_masuk", "lihat_barang_masuk",
  "nilai_mutu", "nilai_kirim", "nilai_harga", "produksi_lapangan", "kalender", "kalender_kelola", "laporan", "iso", "piket", "selesaikan", "keamanan",
  "rekap_pelanggan", "opname", "cat_genteng", "spesifikasi_produk", "ttd_sekretaris", "ekspedisi", "lihat_produksi", "qc_beton", "insiden", "absensi_pekerja", "tutup_buku", "uditch",
  "lihat_keuangan", "lihat_web", "lihat_anak", "penawaran", "jual",
] as const;
export type Perm = (typeof PERMS)[number];

const ROLE_PERMS: Record<Role, readonly Perm[]> = {
  owner: PERMS.filter((p) => p !== "antar"),
  web: ["web"],
  keuangan: ["keuangan", "jual", "lihat_ops"],
  operasional: ["lihat_ops", "pesanan", "pengiriman", "muat", "lacak", "qc", "barang_masuk", "lihat_barang_masuk", "nilai_kirim", "produksi_lapangan", "kalender", "kalender_kelola", "iso", "selesaikan", "rekap_pelanggan", "opname", "cat_genteng", "spesifikasi_produk", "ttd_sekretaris", "qc_beton", "insiden", "absensi_pekerja"],
  gudang: ["lihat_ops", "stok", "muat", "opname", "cat_genteng"],
  sopir: ["antar"],
  qc: ["lihat_ops", "qc", "uji_pasir", "lihat_uji_pasir", "lihat_barang_masuk", "nilai_mutu", "produksi_lapangan", "kalender", "iso", "opname", "cat_genteng", "spesifikasi_produk", "insiden"],
  mandor: ["lihat_ops", "muat", "produksi_lapangan", "kalender", "iso", "piket", "cat_genteng", "insiden"],
  satpam: ["lihat_ops", "muat", "barang_masuk", "lihat_barang_masuk", "uji_pasir", "piket", "insiden"],
  manajer_qc: ["lihat_ops", "qc", "setujui_qc", "lihat_uji_pasir", "lihat_barang_masuk", "iso", "kalender"],
  // Pimpinan (Hamad Salim, Muhamad Abdulah Bajri; keputusan pemilik 07/12): boleh MELIHAT semua bagian (bukan super admin);
  // yang boleh diubah hanya PIMPINAN_WRITE (orderan, penawaran, tanda tangan, nilai harga). Lihat ROLE_WRITE.
  pimpinan: PERMS.filter((p) => !["antar", "keuangan", "web", "ekspedisi", "uditch", "tutup_buku", "keamanan", "jual"].includes(p)),
  // PIC Kendaraan (Cepi) hanya area Ekspedisi di Anak Perusahaan (keputusan pemilik 28/11), tanpa Operasional.
  ekspedisi: ["ekspedisi"],
  absensi: ["lihat_ops", "lihat_produksi", "absensi_pekerja"],
  // + stok (penyesuaian & transfer stok) untuk Ridwan, permintaan pemilik 08/12/2026.
  qcbeton: ["lihat_ops", "qc_beton", "insiden", "produksi_lapangan", "lihat_produksi", "opname", "kalender", "iso", "stok"],
  tutup_buku: ["tutup_buku"],
  // Lina hanya area Proyek U-Ditch di Anak Perusahaan (keputusan pemilik 28/11).
  uditch: ["uditch"],
  // Salsa (keputusan pemilik 28/12/2026): input penjualan lewat invoice saja, tanpa buku besar & kas lain.
  penjualan: ["jual"],
};

/** Izin yang boleh dipakai untuk MENGUBAH data. Default = ROLE_PERMS; pimpinan hanya sebagian (sisanya lihat saja). */
export const PIMPINAN_WRITE: readonly Perm[] = ["pesanan", "penawaran", "ttd_pimpinan", "nilai_harga", "kalender", "laporan"];
const ROLE_WRITE: Partial<Record<Role, readonly Perm[]>> = { pimpinan: PIMPINAN_WRITE };

/** Boleh mengubah data dengan izin ini (bukan sekadar melihat). */
export function canWrite(roles: readonly Role[], perm: Perm) {
  return roles.some((r) => (ROLE_WRITE[r] ?? ROLE_PERMS[r])?.includes(perm));
}

/** Membuat & mengubah jadwal kalender serta menunjuk orangnya: manajer (kantor, manajer QC) dan pimpinan (permintaan pemilik 30/12). Menghapus & mengisi hasil tetap kalender_kelola. */
export const canSchedule = (roles: readonly Role[]) => canWrite(roles, "kalender_kelola") || roles.includes("manajer_qc") || roles.includes("pimpinan");

/** Izin yang dibutuhkan untuk MENGUBAH data di sebuah aplikasi (aksi server). */
export const MODULE_WRITE: Record<ModuleKey, readonly Perm[]> = {
  sopir: ["antar"],
  web: ["web"],
  operasional: ["lihat_ops"],
  keuangan: ["keuangan"],
  anak: ["ekspedisi", "uditch"],
};

/** Keuangan hanya bagian penjualan (peran Penjualan tanpa hak Keuangan penuh / lihat). */
export const salesOnly = (roles: readonly Role[]) => can(roles, "jual") && !can(roles, "keuangan") && !can(roles, "lihat_keuangan");
export const SALES_HOME = "/akuntansi/dokumen/invoice";

/** Hanya bisa melihat aplikasi ini (membuka boleh, mengubah tidak). */
export const readOnlyIn = (roles: readonly Role[], module: ModuleKey) => canOpen(roles, module) && !(module === "keuangan" && salesOnly(roles)) && !MODULE_WRITE[module].some((p) => canWrite(roles, p));

/** Jabatan bawaan dari peran (dipakai bila jabatan akun belum diisi). */
export function roleTitle(roles: readonly Role[]) {
  if (roles.includes("owner")) return "Super admin";
  if (roles.includes("pimpinan")) return "Pimpinan";
  if (roles.includes("keuangan")) return "Keuangan";
  if (roles.includes("ekspedisi")) return "PIC Kendaraan (Ekspedisi)";
  if (roles.includes("uditch")) return "PIC U-Ditch & IBN";
  const first = roles[0];
  return first ? ROLE_SHORT[first] : "";
}

/** Jabatan tampil & jabatan tanda tangan sebuah akun. */
export function titlesOf(u: { roles: readonly Role[]; jobTitle?: string | null; signTitle?: string | null }) {
  const job = u.jobTitle?.trim() || roleTitle(u.roles);
  return { job, sign: u.signTitle?.trim() || job };
}

export function permsOf(roles: readonly Role[]): Set<Perm> {
  return new Set(roles.flatMap((r) => ROLE_PERMS[r] ?? []));
}

export function can(roles: readonly Role[], perm: Perm) {
  return roles.some((r) => ROLE_PERMS[r]?.includes(perm));
}

export type ModuleKey = "sopir" | "web" | "keuangan" | "operasional" | "anak";
export type Via = "pw" | "pin";

export const MODULES: { key: ModuleKey; href: string; login: string; label: string; perms: Perm[]; pin: boolean }[] = [
  // Sopir: aplikasi sendiri (keputusan pemilik 29/11) — daftar tugas antar, peta, konfirmasi muat & terkirim. Masuk dengan nomor HP & PIN.
  { key: "sopir", href: "/sopir", login: "/sopir/masuk", label: "Sopir", perms: ["antar"], pin: true },
  { key: "web", href: "/situs", login: "/situs/masuk", label: "Situs", perms: ["web", "lihat_web"], pin: false },
  { key: "operasional", href: "/operasional", login: "/operasional/masuk", label: "Operasional", perms: ["lihat_ops"], pin: true },
  { key: "keuangan", href: "/akuntansi", login: "/akuntansi/masuk", label: "Keuangan", perms: ["keuangan", "lihat_keuangan", "jual"], pin: false },
  { key: "anak", href: "/anak-usaha", login: "/anak-usaha/masuk", label: "Anak Perusahaan", perms: ["ekspedisi", "uditch", "lihat_anak"], pin: false },
];

export const moduleOf = (key: ModuleKey) => MODULES.find((m) => m.key === key)!;

/** Peran yang berlaku untuk sesi ini: sesi PIN hanya membawa peran lapangan. */
export function effectiveRoles(roles: readonly Role[], via: Via): Role[] {
  return via === "pin" ? roles.filter((r) => FIELD_ROLES.includes(r)) : [...roles];
}

export function normalizeRoles(v: unknown): Role[] {
  const arr = Array.isArray(v) ? v : [];
  const out = arr.filter((r): r is Role => (ROLES as readonly string[]).includes(String(r)));
  return out.length ? Array.from(new Set(out)) : [];
}

export function canOpen(roles: readonly Role[], module: ModuleKey) {
  return moduleOf(module).perms.some((p) => can(roles, p));
}

/** Halaman awal sebuah aplikasi. */
export function moduleHome(roles: readonly Role[], module: ModuleKey) {
  if (module === "keuangan" && salesOnly(roles)) return SALES_HOME;
  return moduleOf(module).href;
}

/** Tujuan bila halaman yang diminta bukan haknya: satu-satunya aplikasi yang boleh dibuka, atau halaman pilih aplikasi. */
export function homeFor(roles: readonly Role[]) {
  const mods = MODULES.filter((m) => canOpen(roles, m.key));
  if (mods.length === 1) return moduleHome(roles, mods[0].key);
  return mods.length ? "/internal" : null;
}

/** Path tujuan setelah login: hanya path internal di aplikasi yang boleh dibuka. */
export function safeNext(next: unknown, roles: readonly Role[]) {
  const n = String(next ?? "");
  if (!n.startsWith("/") || n.startsWith("//") || n.includes("\\")) return null;
  if (n === "/internal/pengguna" || n.startsWith("/internal/pengguna/")) return roles.includes("owner") ? n : null;
  const mod = MODULES.find((m) => n === m.href || n.startsWith(`${m.href}/`));
  if (!mod || n.startsWith(mod.login)) return null;
  if (!canOpen(roles, mod.key)) return null;
  return n;
}

/** Normalisasi nomor HP Indonesia ke bentuk 62xxxxxxxxx; null bila tidak masuk akal. */
export function normalizePhone(v: unknown): string | null {
  let d = String(v ?? "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("0")) d = `62${d.slice(1)}`;
  else if (d.startsWith("8")) d = `62${d}`;
  if (!/^628\d{7,12}$/.test(d)) return null;
  return d;
}

/** Tampilkan 62812… sebagai 0812-xxxx-xxxx. */
export function formatPhone(p: string | null | undefined) {
  if (!p) return "";
  const local = p.startsWith("62") ? `0${p.slice(2)}` : p;
  return local.replace(/^(\d{4})(\d{4})(\d+)$/, "$1-$2-$3");
}

/** PIN 6 digit yang terlalu mudah ditebak ditolak. */
export function weakPin(pin: string) {
  if (!/^\d{6}$/.test(pin)) return "PIN harus 6 angka.";
  if (/^(\d)\1{5}$/.test(pin)) return "PIN tidak boleh angka yang sama semua.";
  const asc = "0123456789012345";
  const desc = "9876543210987654";
  if (asc.includes(pin) || desc.includes(pin)) return "PIN tidak boleh angka berurutan.";
  if (/^(\d\d)\1\1$/.test(pin) || /^(\d{3})\1$/.test(pin)) return "PIN terlalu mudah ditebak; pakai kombinasi lain.";
  return null;
}
