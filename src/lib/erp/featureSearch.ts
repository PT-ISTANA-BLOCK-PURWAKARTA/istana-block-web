// Daftar halaman untuk "Cari fitur" di menu. Disusun dari menu, ubin, dan Pusat Laporan yang sudah ada, jadi menu baru otomatis bisa dicari.
import type { IconName } from "@/components/panel/Icon";
import { ANAK_HUBS } from "@/lib/erp/anakMenu";
import { allowed, ANAK_ITEMS, KEUANGAN_ITEMS, OPS_MENU, SALES_TABS, situsItems } from "@/lib/erp/menus";
import { HUBS, REPORT_CATS } from "@/lib/erp/zahirMenu";
import { can, canOpen, canSchedule, canWrite, MODULES, moduleOf, salesOnly, type ModuleKey, type Role } from "@/lib/roles";

export type Feature = { href: string; label: string; module: ModuleKey; app: string; group?: string; icon: IconName; keys: string };

/** Sebutan sehari-hari yang tidak ada di nama menunya. */
const ALIAS: Record<string, string> = {
  "/operasional/pesanan": "po order orderan",
  "/operasional/pengiriman": "kirim antar delivery",
  "/operasional/lacak": "gps posisi mobil peta",
  "/operasional/stok": "gudang persediaan inventori",
  "/operasional/stok/penyesuaian": "koreksi stok saldo awal rusak hilang",
  "/akuntansi/penyesuaian-stok": "koreksi stok opname saldo awal rusak hilang persediaan",
  "/operasional/stok/opname": "hitung stok",
  "/operasional/produksi": "hasil pabrik adukan",
  "/operasional/uji-pasir": "tes lumpur quarry",
  "/operasional/bahan-baku": "pasir abu batu semen quarry pemasok",
  "/operasional/qc": "uji kuat tekan mutu rnd r&d percobaan regular",
  "/operasional/qc-beton": "uji kuat tekan mutu precast slump rnd r&d percobaan regular",
  "/operasional/kalender": "jadwal rapat training agenda schedule acara",
  "/operasional/absensi-pekerja": "kehadiran absen",
  "/operasional/insiden": "kecelakaan k3 kejadian",
  "/operasional/armada": "mobil truk kendaraan",
  "/operasional/sopir": "supir driver",
  "/operasional/jadwal-sopir": "supir driver libur",
  "/operasional/gerbang": "satpam keluar masuk mobil",
  "/operasional/keamanan": "backup cadangan log aktivitas",
  "/operasional/pelanggan": "customer pembeli",
  "/operasional/rekap-pelanggan": "customer pembeli",
  "/operasional/rekap-iso": "sasaran mutu f-ib",
  "/akuntansi/kontak": "customer pelanggan supplier pemasok",
  "/akuntansi/akun": "coa perkiraan",
  "/akuntansi/dokumen/invoice": "tagihan faktur penjualan po kirim",
  "/akuntansi/dokumen/surat-jalan": "sj do",
  "/akuntansi/gaji": "payroll upah",
  "/akuntansi/kasbon": "pinjaman karyawan",
  "/akuntansi/uang-muka": "dp",
  "/akuntansi/laporan/piutang": "belum lunas tagihan",
  "/akuntansi/laporan/hutang": "utang belum bayar",
  "/akuntansi/tutup-buku": "audit closing",
  "/anak-usaha/uditch": "cashflow lina kas",
  "/anak-usaha/ibn": "cashflow lina kas",
  "/anak-usaha/biaya-armada": "solar bbm mobil",
  "/situs/produk": "harga katalog foto",
  "/situs/artikel": "blog",
  "/internal/pesan": "chat grup obrolan kirim berkas",
  "/internal/pengguna": "akun password karyawan peran",
};

/** Halaman yang boleh dibuka akun ini. Satu alamat muncul sekali; nama lainnya tetap ikut dicari. */
export function featuresFor(roles: readonly Role[]): Feature[] {
  const map = new Map<string, Feature>();
  const add = (module: ModuleKey, f: { href?: string; label: string; icon: IconName; group?: string }) => {
    if (!f.href) return;
    const seen = map.get(f.href);
    if (seen) { seen.keys += ` ${f.label}`; return; }
    map.set(f.href, { href: f.href, label: f.label, icon: f.icon, group: f.group, module, app: moduleOf(module).label, keys: ALIAS[f.href] ?? "" });
  };
  const skip = (href: string) => href.includes("/menu/");

  if (canOpen(roles, "operasional")) {
    for (const e of OPS_MENU) for (const t of e.tabs) if (allowed(roles, t) && !t.href.startsWith("/akuntansi")) add(t.href === "/sopir" ? "sopir" : "operasional", { ...t, icon: e.icon, group: e.tabs.length > 1 ? e.label : e.group });
    if (canWrite(roles, "pesanan")) add("operasional", { href: "/operasional/pesanan/baru", label: "Buat pesanan (PO) baru", icon: "pencil", group: "Pesanan" });
    if (canWrite(roles, "pengiriman")) add("operasional", { href: "/operasional/pengiriman/baru", label: "Buat pengiriman baru", icon: "pencil", group: "Pengiriman" });
    if (canSchedule(roles)) add("operasional", { href: "/operasional/kalender/baru", label: "Buat acara kalender", icon: "pencil", group: "Kantor" });
    if (can(roles, "kalender") && can(roles, "iso")) add("operasional", { href: "/operasional/kalender/pekerjaan", label: "Jadwal maintenance & ganti cetakan", icon: "pencil", group: "Kantor" });
  }
  if (salesOnly(roles)) for (const t of SALES_TABS) add("keuangan", { ...t, icon: "doc", group: "Penjualan" });
  else if (canOpen(roles, "keuangan")) {
    for (const i of KEUANGAN_ITEMS) if (!skip(i.href) && !i.also) add("keuangan", i);
    for (const h of HUBS) for (const t of h.tiles) if (!t.href?.endsWith("/baru") || canWrite(roles, "keuangan")) add("keuangan", { ...t, group: h.title });
    for (const c of REPORT_CATS) for (const tab of c.tabs) for (const r of tab.items) add("keuangan", { ...r, icon: c.icon, group: c.label });
  }
  if (canOpen(roles, "anak")) {
    for (const i of ANAK_ITEMS) if (!skip(i.href) && allowed(roles, i)) add("anak", i);
    for (const h of ANAK_HUBS) {
      if (!h.perms.some((p) => can(roles, p))) continue;
      for (const t of h.tiles) if (!t.href?.endsWith("/baru") || canWrite(roles, "ekspedisi")) add("anak", { ...t, group: h.title });
    }
  }
  if (canOpen(roles, "web")) for (const i of situsItems(roles.includes("owner"))) add("web", i);
  const home = roles.length && (MODULES.find((m) => canOpen(roles, m.key))?.key);
  if (home) add(home, { href: "/internal/pesan", label: "Pesan tim", icon: "chat", group: "Semua aplikasi" });
  return [...map.values()];
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Semua kata harus cocok; nama menu diutamakan, lalu aplikasi yang sedang dibuka. */
export function searchFeatures(list: Feature[], query: string, module: ModuleKey, limit = 12): Feature[] {
  const words = norm(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  const phrase = words.join(" ");
  const scored: { f: Feature; score: number }[] = [];
  for (const f of list) {
    const label = norm(f.label);
    const rest = ` ${norm(`${f.keys} ${f.group ?? ""} ${f.app}`)}`;
    let score = label === phrase ? 34 : label.startsWith(phrase) ? 30 : 0;
    for (const w of words) {
      const s = ` ${label}`.includes(` ${w}`) ? 10 : label.includes(w) ? 6 : rest.includes(` ${w}`) ? 4 : rest.includes(w) && w.length > 2 ? 1 : 0;
      if (!s) { score = -1; break; }
      score += s;
    }
    if (score > 0) scored.push({ f, score: score + (f.module === module ? 8 : 0) - label.length / 100 });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.f);
}
