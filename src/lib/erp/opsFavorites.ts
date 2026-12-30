// Empat menu di bilah bawah HP Operasional: bawaan per peran, bisa diatur sendiri (tersimpan di HP itu, per akun).
import type { Role } from "@/lib/roles";

export const MAX_FAVORITES = 4;

/** Nama menu (OPS_MENU.label) menurut pekerjaan utama peran itu. Peran pertama yang cocok dipakai. */
const BY_ROLE: [Role, string[]][] = [
  ["owner", ["Pesanan", "Pengiriman", "Stok", "Produksi & target"]],
  ["operasional", ["Pesanan", "Pengiriman", "Stok", "Produksi & target"]],
  ["pimpinan", ["Laporan pimpinan", "Produksi & target", "Stok", "QC"]],
  ["manajer_qc", ["QC", "Uji & bahan baku", "Produksi & target", "Kalender"]],
  ["qcbeton", ["QC", "Produksi & target", "Stok", "Kalender"]],
  ["qc", ["QC", "Uji & bahan baku", "Produksi & target", "Kalender"]],
  ["gudang", ["Stok", "Produksi & target", "Pengiriman", "Pesanan"]],
  ["satpam", ["Pengiriman", "Barang masuk", "Uji & bahan baku", "Piket & keamanan"]],
  ["mandor", ["Produksi & target", "Pengiriman", "Piket & keamanan", "Kalender"]],
  ["ekspedisi", ["Armada & sopir", "Pengiriman", "Pesanan", "Stok"]],
  ["absensi", ["Absensi pekerja", "Produksi & target", "Stok", "Pesanan"]],
  ["keuangan", ["Pesanan", "Pengiriman", "Stok", "Barang masuk"]],
];

/** Alamat 4 menu bawaan yang memang boleh dibuka akun ini; sisa tempat diisi menu lain dari atas. */
export function defaultFavorites(roles: readonly Role[], items: { href: string; label: string }[]): string[] {
  const wish = BY_ROLE.find(([r]) => roles.includes(r))?.[1] ?? [];
  const picked = wish.flatMap((label) => items.find((i) => i.label === label)?.href ?? []);
  return [...new Set([...picked, ...items.map((i) => i.href)])].slice(0, MAX_FAVORITES);
}

/** Pilihan tersimpan yang masih sah; null = pakai bawaan. */
export function validFavorites(saved: unknown, items: { href: string }[]): string[] | null {
  if (!Array.isArray(saved)) return null;
  const ok = [...new Set(saved)].filter((h): h is string => typeof h === "string" && items.some((i) => i.href === h)).slice(0, MAX_FAVORITES);
  return ok.length ? ok : null;
}
