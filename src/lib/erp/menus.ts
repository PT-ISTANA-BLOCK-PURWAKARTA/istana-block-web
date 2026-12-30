// Susunan menu semua aplikasi panel. Data murni (tanpa import server): dipakai layout tiap aplikasi dan pencarian fitur (lib/erp/featureSearch.ts).
import type { IconName } from "@/components/panel/Icon";
import type { ShellItem } from "@/components/panel/PanelNav";
import { can, type Perm, type Role } from "@/lib/roles";

export type Tab = { href: string; label: string; perm?: Perm | Perm[] };
export type Entry = { label: string; /** nama pendek di bilah bawah & ubin HP */ short?: string; icon: IconName; group?: string; /** berdiri sendiri di bawah semua grup */ bottom?: boolean; tabs: Tab[] };

/**
 * Menu ringkas: halaman yang sejenis disatukan jadi satu menu dengan tab di atas halaman.
 * Tab tanpa "perm" tampil untuk semua yang boleh membuka operasional (termasuk staf keuangan, hanya baca).
 * Tautan menu = tab pertama yang boleh dibuka akun ini.
 */
export const OPS_MENU: Entry[] = [
  { label: "Ringkasan", icon: "home", tabs: [{ href: "/operasional" }].map((t) => ({ ...t, label: "Ringkasan" })) },
  { label: "Laporan pimpinan", short: "Laporan", icon: "report", tabs: [{ href: "/operasional/laporan", label: "Laporan pimpinan", perm: "laporan" }] },
  { label: "Kalender", icon: "calendar", tabs: [{ href: "/operasional/kalender", label: "Kalender", perm: "kalender" }] },
  { label: "Pesanan", icon: "clipboard", group: "Penjualan & Dokumen", tabs: [
    { href: "/operasional/pesanan", label: "Pesanan (PO)" },
    { href: "/operasional/pending-order", label: "Pending Order" },
    { href: "/operasional/rencana-pesanan", label: "Rencana pesanan", perm: ["pesanan", "keuangan"] },
  ] },
  { label: "Pelanggan", icon: "users", group: "Penjualan & Dokumen", tabs: [
    { href: "/operasional/pelanggan", label: "Pelanggan", perm: ["pesanan", "pengiriman", "keuangan"] },
    { href: "/operasional/rekap-pelanggan", label: "Rekap Pelanggan", perm: "rekap_pelanggan" },
  ] },
  // Penawaran, invoice & surat jalan hanya di Keuangan (pemilik 28/12/2026); menu ini membukanya langsung dari Operasional.
  { label: "Penawaran & invoice", short: "Penawaran", icon: "invoice", group: "Penjualan & Dokumen", tabs: [{ href: "/akuntansi/dokumen/invoice", label: "Penawaran & invoice (Keuangan)", perm: "jual" }] },
  { label: "Pengiriman", icon: "truck", group: "Pengiriman & Kendaraan", tabs: [
    { href: "/operasional/pengiriman", label: "Pengiriman" },
    { href: "/operasional/muatan", label: "Muatan", perm: "muat" },
    { href: "/operasional/lacak", label: "Lacak truk", perm: "lacak" },
  ] },
  { label: "Tugas antar saya", short: "Tugas saya", icon: "route", group: "Pengiriman & Kendaraan", tabs: [{ href: "/sopir", label: "Tugas antar saya", perm: "antar" }] },
  { label: "Armada & sopir", short: "Armada", icon: "car", group: "Pengiriman & Kendaraan", tabs: [
    { href: "/operasional/armada", label: "Armada", perm: ["pengiriman", "keuangan", "ekspedisi"] },
    { href: "/operasional/sopir", label: "Sopir", perm: ["pengiriman", "keuangan", "ekspedisi"] },
    { href: "/operasional/jadwal-sopir", label: "Jadwal sopir", perm: ["pengiriman", "keuangan", "ekspedisi"] },
    { href: "/operasional/gerbang", label: "Buku gerbang", perm: ["muat", "pengiriman", "keamanan", "keuangan"] },
  ] },
  { label: "Produksi & target", short: "Produksi", icon: "factory", group: "Produksi & Stok", tabs: [
    { href: "/operasional/produksi", label: "Hasil produksi", perm: ["stok", "keuangan", "lihat_produksi", "produksi_lapangan", "setujui_qc", "ttd_pimpinan"] },
    { href: "/operasional/target-produksi", label: "Target produksi", perm: ["stok", "keuangan", "produksi_lapangan", "lihat_produksi"] },
  ] },
  { label: "Stok", icon: "stack", group: "Produksi & Stok", tabs: [
    { href: "/operasional/stok", label: "Stok barang" },
    { href: "/operasional/stok/penyesuaian", label: "Penyesuaian", perm: ["stok", "keuangan"] },
    { href: "/operasional/stok/opname", label: "Opname", perm: "opname" },
    { href: "/operasional/transfer-stok", label: "Transfer", perm: ["stok", "keuangan"] },
    { href: "/operasional/stok/cat-genteng", label: "Cat genteng", perm: "cat_genteng" },
    { href: "/operasional/hapus-produksi", label: "Produksi dihapus", perm: ["stok", "keuangan"] },
  ] },
  { label: "Barang masuk", icon: "inbox", group: "Produksi & Stok", tabs: [{ href: "/operasional/barang-masuk", label: "Barang masuk", perm: ["barang_masuk", "lihat_barang_masuk"] }] },
  { label: "QC", short: "Uji mutu", icon: "flask", group: "QC & Mutu", tabs: [
    { href: "/operasional/qc", label: "QC paving", perm: ["qc", "setujui_qc", "ttd_pimpinan"] },
    { href: "/operasional/qc-beton", label: "QC Beton", perm: "qc_beton" },
  ] },
  { label: "Uji & bahan baku", short: "Bahan baku", icon: "sand", group: "QC & Mutu", tabs: [
    { href: "/operasional/uji-pasir", label: "Uji lumpur pasir", perm: ["uji_pasir", "lihat_uji_pasir", "ttd_sekretaris"] },
    { href: "/operasional/bahan-baku", label: "Bahan baku & supplier", perm: ["lihat_uji_pasir", "nilai_mutu", "nilai_kirim", "nilai_harga"] },
    { href: "/operasional/spesifikasi-produk", label: "Spesifikasi produk", perm: "spesifikasi_produk" },
  ] },
  { label: "Absensi pekerja", short: "Absensi", icon: "users", group: "Tim & Pengaturan", tabs: [{ href: "/operasional/absensi-pekerja", label: "Absensi pekerja", perm: "absensi_pekerja" }] },
  { label: "Piket & keamanan", short: "Piket", icon: "shield", group: "Tim & Pengaturan", tabs: [
    { href: "/operasional/piket", label: "Piket", perm: ["piket", "selesaikan", "kalender_kelola"] },
    { href: "/operasional/keamanan", label: "Keamanan data", perm: "keamanan" },
  ] },
  { label: "Akun saya", short: "Akun", icon: "user", group: "Tim & Pengaturan", tabs: [{ href: "/operasional/profil", label: "Akun saya" }] },
  // Permintaan pemilik 28/12: Form ISO berdiri sendiri (bukan di dalam grup) di paling bawah menu.
  { label: "Form ISO", icon: "award", bottom: true, tabs: [
    { href: "/operasional/rekap-iso", label: "Rekap ISO", perm: "iso" },
    { href: "/operasional/insiden", label: "Lapor Insiden", perm: "insiden" },
    { href: "/operasional/surat-pesanan", label: "Surat pesanan", perm: "pesanan" },
  ] },
];

/** Kelompok menu Operasional + ikonnya, susunan sama dengan app kirim (permintaan pemilik 30/12/2026). */
export const OPS_GROUPS: { label: string; icon: IconName }[] = [
  { label: "Penjualan & Dokumen", icon: "doc" },
  { label: "Pengiriman & Kendaraan", icon: "truck" },
  { label: "Produksi & Stok", icon: "factory" },
  { label: "QC & Mutu", icon: "flask" },
  { label: "Tim & Pengaturan", icon: "users" },
];

/** Tab/menu tanpa izin khusus terbuka untuk semua yang boleh membuka aplikasinya. */
export const allowed = (roles: readonly Role[], t: { perm?: Perm | Perm[] }) => !t.perm || (Array.isArray(t.perm) ? t.perm : [t.perm]).some((p) => can(roles, p));

/**
 * Menu atas horizontal Keuangan (tema Istana Block):
 * Dashboard · Data · Buku Besar · Penjualan · Pembelian · Kas & Bank · Persediaan · Laporan · Lainnya.
 * Akses "Akun saya" (/akuntansi/profil) tersedia langsung di menu profil kanan atas TopNav.
 */
/** Dokumen penjualan di Keuangan: tab di atas halaman, dan satu-satunya menu untuk peran Penjualan (Salsa). */
export const SALES_TABS = [
  { href: "/akuntansi/dokumen/penawaran", label: "Surat penawaran harga" },
  { href: "/akuntansi/dokumen/invoice", label: "Invoice" },
  { href: "/akuntansi/dokumen/surat-jalan", label: "Surat jalan" },
];
export const SALES_ITEMS: ShellItem[] = [
  { href: "/akuntansi/dokumen/invoice", label: "Penawaran · Invoice · Surat Jalan", icon: "doc", also: ["/akuntansi/dokumen/penawaran", "/akuntansi/dokumen/surat-jalan"] },
];

export const KEUANGAN_ITEMS: ShellItem[] = [
  { href: "/akuntansi", label: "Dashboard", icon: "home" },
  { href: "/akuntansi/menu/data", label: "Semua menu Data", group: "Data", icon: "menu" },
  { href: "/akuntansi/kontak", label: "Nama Alamat", group: "Data", icon: "users" },
  { href: "/akuntansi/barang", label: "Produk", group: "Data", icon: "box" },
  { href: "/akuntansi/akun", label: "Daftar Rekening", group: "Data", icon: "list" },
  { href: "/akuntansi/harta-tetap", label: "Harta Tetap", group: "Data", icon: "factory" },
  { href: "/akuntansi/data/proyek", label: "Proyek", group: "Data", icon: "clipboard" },
  { href: "/akuntansi/data/departemen", label: "Departemen", group: "Data", icon: "id" },
  { href: "/akuntansi/data/pajak", label: "Pajak", group: "Data", icon: "doc" },
  { href: "/akuntansi/data/satuan", label: "Satuan", group: "Data", icon: "adjust" },
  { href: "/akuntansi/data/mata-uang", label: "Mata Uang", group: "Data", icon: "cash" },
  { href: "/akuntansi/menu/buku-besar", label: "Semua menu Buku Besar", group: "Buku Besar", icon: "menu" },
  { href: "/akuntansi/jurnal", label: "Jurnal Umum", group: "Buku Besar", icon: "book" },
  { href: "/akuntansi/laporan/buku-besar", label: "Buku Besar", group: "Buku Besar", icon: "ledger" },
  { href: "/akuntansi/laporan/neraca-saldo", label: "Neraca Saldo", group: "Buku Besar", icon: "adjust" },
  { href: "/akuntansi/anggaran", label: "Anggaran", group: "Buku Besar", icon: "chart" },
  { href: "/akuntansi/harta-tetap/penyusutan", label: "Penyusutan Bulanan", group: "Buku Besar", icon: "calendar" },
  { href: "/akuntansi/menu/penjualan", label: "Semua menu Penjualan", group: "Penjualan", icon: "menu" },
  // Permintaan pemilik 09/12: penawaran, invoice & surat jalan disatukan seperti app kirim (satu menu, tab di atas halaman).
  { href: "/akuntansi/dokumen/penawaran", label: "Penawaran · Invoice · Surat Jalan", group: "Penjualan", icon: "doc", also: ["/akuntansi/dokumen/invoice", "/akuntansi/dokumen/surat-jalan"] },
  { href: "/akuntansi/penjualan", label: "Faktur Penjualan", group: "Penjualan", icon: "invoice" },
  { href: "/akuntansi/penerimaan", label: "Penerimaan Penjualan", group: "Penjualan", icon: "receive" },
  { href: "/akuntansi/uang-muka", label: "Uang Muka Penjualan", group: "Penjualan", icon: "pay" },
  { href: "/akuntansi/retur", label: "Retur Penjualan", group: "Penjualan", icon: "undo" },
  { href: "/akuntansi/menu/pembelian", label: "Semua menu Pembelian", group: "Pembelian", icon: "menu" },
  { href: "/akuntansi/pesanan-pembelian?jenis=rfq", label: "Permintaan Penawaran", group: "Pembelian", icon: "mail" },
  { href: "/akuntansi/pesanan-pembelian", label: "Pesanan Pembelian", group: "Pembelian", icon: "clipboard" },
  { href: "/akuntansi/dokumen/surat-pesanan", label: "Surat Pesanan Barang", group: "Pembelian", icon: "mail" },
  { href: "/akuntansi/pembelian", label: "Faktur Pembelian", group: "Pembelian", icon: "cart" },
  { href: "/akuntansi/pembayaran", label: "Pembayaran Pembelian", group: "Pembelian", icon: "pay" },
  { href: "/akuntansi/uang-muka?jenis=pembelian", label: "Uang Muka Pembelian", group: "Pembelian", icon: "receive" },
  { href: "/akuntansi/retur?jenis=pembelian", label: "Retur Pembelian", group: "Pembelian", icon: "undo" },
  { href: "/akuntansi/menu/kas-bank", label: "Semua menu Kas & Bank", group: "Kas & Bank", icon: "menu" },
  { href: "/akuntansi/kas", label: "Daftar Kas & Bank", group: "Kas & Bank", icon: "cash" },
  { href: "/akuntansi/kas?jenis=masuk", label: "Kas Masuk", group: "Kas & Bank", icon: "receive" },
  { href: "/akuntansi/kas?jenis=keluar", label: "Kas Keluar", group: "Kas & Bank", icon: "pay" },
  { href: "/akuntansi/kas?jenis=transfer", label: "Transfer Kas", group: "Kas & Bank", icon: "adjust" },
  { href: "/akuntansi/kas/rekonsiliasi", label: "Rekonsiliasi Bank", group: "Kas & Bank", icon: "check" },
  { href: "/akuntansi/giro", label: "Giro Masuk", group: "Kas & Bank", icon: "doc" },
  { href: "/akuntansi/giro?jenis=keluar", label: "Giro Keluar", group: "Kas & Bank", icon: "doc" },
  { href: "/akuntansi/menu/persediaan", label: "Semua menu Persediaan", group: "Persediaan", icon: "menu" },
  { href: "/akuntansi/penyesuaian-stok", label: "Penyesuaian Stok", group: "Persediaan", icon: "adjust" },
  { href: "/akuntansi/ops/barang-masuk", label: "Penerimaan Barang", group: "Persediaan", icon: "inbox" },
  { href: "/akuntansi/ops/rencana", label: "Rencana Pesanan", group: "Persediaan", icon: "calendar" },
  { href: "/akuntansi/laporan", label: "Pusat Laporan", group: "Laporan", icon: "chart" },
  { href: "/akuntansi/laporan/neraca-12", label: "Neraca - 12 Bulan", group: "Laporan", icon: "ledger" },
  { href: "/akuntansi/laporan/kartu?jenis=piutang", label: "Kartu Piutang / Hutang", group: "Laporan", icon: "book" },
  { href: "/akuntansi/laporan/laba-rugi-12", label: "Laba Rugi - 12 Bulan", group: "Laporan", icon: "report" },
  { href: "/akuntansi/menu/lainnya", label: "Semua menu Lainnya", group: "Lainnya", icon: "menu" },
  { href: "/akuntansi/gaji", label: "Gaji & slip gaji", group: "Lainnya", icon: "report" },
  { href: "/akuntansi/kasbon", label: "Kasbon karyawan", group: "Lainnya", icon: "cash" },
  { href: "/akuntansi/tutup-buku", label: "Tutup Buku & Audit", group: "Lainnya", icon: "check" },
  { href: "/akuntansi/pengaturan", label: "Pengaturan", group: "Lainnya", icon: "gear" },
];

// Anak perusahaan, terpisah dari Operasional Pabrik & keuangan IB: Ekspedisi Istana Block (PIC Kendaraan: Cepi),
// Proyek U-Ditch & IBN (CV. Istana Bangun Nusantara, PIC: Lina). Memakai navbar atas horizontal & kartu bento tema Istana Block.
// Keuangan IB tidak lagi membuka Anak Perusahaan (keputusan pemilik 07/12); pimpinan melihat lewat "lihat_anak".
const EKSPEDISI: Perm[] = ["ekspedisi", "lihat_anak"];
const UDITCH: Perm[] = ["uditch", "lihat_anak"];
const BERTUGAS: Perm[] = ["ekspedisi", "uditch", "lihat_anak"];
export const ANAK_ITEMS: ShellItem[] = [
  { href: "/anak-usaha", label: "Ringkasan", icon: "home" },
  { href: "/anak-usaha/kendaraan-bertugas", label: "Kendaraan bertugas", group: "Ekspedisi Istana Block", icon: "truck", perm: BERTUGAS },
  { href: "/anak-usaha/menu/ekspedisi", label: "Semua menu Ekspedisi", group: "Ekspedisi", icon: "menu", perm: EKSPEDISI },
  { href: "/anak-usaha/biaya-armada", label: "Biaya Armada", group: "Ekspedisi", icon: "car", perm: EKSPEDISI },
  { href: "/anak-usaha/invoice-angkutan", label: "Invoice Angkutan", group: "Ekspedisi", icon: "invoice", perm: EKSPEDISI },
  { href: "/anak-usaha/dana-cepi", label: "Dana Cepi", group: "Ekspedisi", icon: "pay", perm: EKSPEDISI },
  { href: "/anak-usaha/hutang-piutang-ekspedisi", label: "Hutang Piutang", group: "Ekspedisi", icon: "ledger", perm: EKSPEDISI },
  { href: "/anak-usaha/piutang-cepi", label: "Piutang Cepi", group: "Ekspedisi", icon: "book", perm: EKSPEDISI },
  { href: "/anak-usaha/kasbon-sopir", label: "Kasbon Sopir", group: "Ekspedisi", icon: "cash", perm: EKSPEDISI },
  { href: "/anak-usaha/menu/uditch", label: "Semua menu U-Ditch", group: "Proyek U-Ditch", icon: "menu", perm: UDITCH },
  { href: "/anak-usaha/uditch", label: "Operational U-Ditch", group: "Proyek U-Ditch", icon: "book", perm: UDITCH },
  { href: "/anak-usaha/invoice-uditch", label: "Invoice U-Ditch", group: "Proyek U-Ditch", icon: "invoice", perm: UDITCH },
  { href: "/anak-usaha/hutang-piutang", label: "Hutang Piutang", group: "Proyek U-Ditch", icon: "ledger", perm: UDITCH },
  { href: "/anak-usaha/stok-uditch", label: "Bahan Baku & Stok", group: "Proyek U-Ditch", icon: "sand", perm: UDITCH },
  { href: "/anak-usaha/gaji", label: "Slip Gaji U-Ditch", group: "Proyek U-Ditch", icon: "pay", perm: UDITCH },
  { href: "/anak-usaha/mix-design", label: "Mix Design U-Ditch", group: "Proyek U-Ditch", icon: "flask", perm: UDITCH },
  { href: "/anak-usaha/surat-jalan-uditch", label: "Surat Jalan U-Ditch", group: "Proyek U-Ditch", icon: "truckGo", perm: UDITCH },
  { href: "/anak-usaha/menu/ibn", label: "Semua menu IBN", group: "IBN", icon: "menu", perm: UDITCH },
  { href: "/anak-usaha/ibn", label: "Buku Kas IBN", group: "IBN", icon: "book", perm: UDITCH },
  { href: "/anak-usaha/invoice-ibn", label: "Invoice IBN", group: "IBN", icon: "invoice", perm: UDITCH },
  { href: "/anak-usaha/bahan-baku", label: "Bahan Baku IBN", group: "IBN", icon: "sand", perm: UDITCH },
  { href: "/anak-usaha/surat-jalan-ibn", label: "Surat Jalan IBN", group: "IBN", icon: "truck", perm: UDITCH },
];

export const situsItems = (owner: boolean): ShellItem[] => [
  { href: "/situs", label: "Ringkasan", icon: "home" },
  { href: "/situs/produk", label: "Produk & harga", group: "Isi situs", icon: "box" },
  { href: "/situs/artikel", label: "Artikel", group: "Isi situs", icon: "doc" },
  { href: "/situs/halaman", label: "Halaman", group: "Isi situs", icon: "page" },
  { href: "/situs/testimoni", label: "Testimoni", group: "Isi situs", icon: "star" },
  { href: "/situs/pengaturan", label: "Info & kontak", group: "Isi situs", icon: "info" },
  ...(owner ? [{ href: "/internal/pengguna", label: "Pengguna & peran", group: "Akun", icon: "users" } as ShellItem] : []),
  { href: "/situs/akun", label: "Akun saya", group: "Akun", icon: "user" },
];
