// Susunan menu ubin (gaya Zahir Accounting 6, disegarkan) dan katalog Pusat Laporan.
// Ubin/laporan tanpa `href` = fitur Zahir yang belum ada di web → tampil terkunci dengan label "Segera".
import type { IconName } from "@/components/panel/Icon";

export type TileColor = "blue" | "navy" | "red" | "crimson" | "lime" | "green" | "purple" | "salmon" | "brown" | "cyan" | "orange";
export type Tile = { label: string; href?: string; icon: IconName; color: TileColor; w?: 1 | 2; h?: 1 | 2; note?: string };
export type Hub = { slug: string; title: string; sub: string; tiles: Tile[] };

export const HUBS: Hub[] = [
  {
    slug: "data",
    title: "Data-Data",
    sub: "Data induk: nama alamat, rekening perkiraan, produk.",
    tiles: [
      { label: "Data Nama Alamat", href: "/akuntansi/kontak", icon: "users", color: "blue", w: 2 },
      { label: "Data Rekening", href: "/akuntansi/akun", icon: "list", color: "red" },
      { label: "Data Mata Uang", href: "/akuntansi/data/mata-uang", icon: "cash", color: "navy" },
      { label: "Data Proyek", href: "/akuntansi/data/proyek", icon: "clipboard", color: "green" },
      { label: "Data Produk", href: "/akuntansi/barang", icon: "box", color: "crimson", h: 2 },
      { label: "Satuan Pengukuran", href: "/akuntansi/data/satuan", icon: "adjust", color: "lime" },
      { label: "Data Pajak", href: "/akuntansi/data/pajak", icon: "doc", color: "purple" },
      { label: "Data Departemen", href: "/akuntansi/data/departemen", icon: "id", color: "salmon" },
      { label: "Data Harta Tetap", href: "/akuntansi/harta-tetap", icon: "factory", color: "cyan" },
    ],
  },
  {
    slug: "buku-besar",
    title: "Buku Besar",
    sub: "Rekening perkiraan, jurnal umum, buku besar dan neraca saldo.",
    tiles: [
      { label: "Daftar Rekening Perkiraan", href: "/akuntansi/akun", icon: "list", color: "red" },
      { label: "Buku Besar", href: "/akuntansi/laporan/buku-besar", icon: "ledger", color: "blue", w: 2 },
      { label: "Neraca Saldo", href: "/akuntansi/laporan/neraca-saldo", icon: "adjust", color: "navy" },
      { label: "Transaksi Jurnal Umum", href: "/akuntansi/jurnal/baru", icon: "book", color: "lime", w: 2 },
      { label: "Daftar Jurnal", href: "/akuntansi/jurnal", icon: "doc", color: "blue" },
      { label: "Kunci Periode", href: "/akuntansi/pengaturan", icon: "lock", color: "purple" },
      { label: "Anggaran", href: "/akuntansi/anggaran", icon: "chart", color: "salmon" },
      { label: "Jejak Audit", href: "/akuntansi/laporan/jejak-audit", icon: "shield", color: "crimson" },
      { label: "Neraca - 12 Bulan", href: "/akuntansi/laporan/neraca-12", icon: "ledger", color: "brown" },
      { label: "Laba Rugi - 12 Bulan", href: "/akuntansi/laporan/laba-rugi-12", icon: "report", color: "cyan" },
    ],
  },
  {
    slug: "penjualan",
    title: "Penjualan",
    sub: "Dari penawaran harga sampai pembayaran piutang.",
    tiles: [
      { label: "Penawaran Harga", href: "/akuntansi/dokumen/penawaran", icon: "mail", color: "blue" },
      // Order Penjualan, Invoice (Surat Tagihan) dan Invoice Penjualan disatukan jadi satu "Invoice" (permintaan pemilik 30/11/2026):
      // semua penjualan dibuat lewat invoice → surat jalan. Halaman lama tetap bisa dibuka dari Laporan.
      { label: "Invoice", href: "/akuntansi/dokumen/invoice", icon: "invoice", color: "orange", w: 2 },
      { label: "Surat Jalan (Pengiriman Barang)", href: "/akuntansi/dokumen/surat-jalan", icon: "truck", color: "red", w: 2 },
      { label: "Piutang Usaha", href: "/akuntansi/laporan/piutang", icon: "book", color: "crimson" },
      { label: "Pembayaran Piutang Usaha", href: "/akuntansi/penerimaan", icon: "receive", color: "purple" },
      { label: "Uang Muka Penjualan", href: "/akuntansi/uang-muka", icon: "pay", color: "salmon" },
      { label: "Retur Penjualan", href: "/akuntansi/retur", icon: "undo", color: "brown" },
      { label: "Kartu Piutang", href: "/akuntansi/laporan/kartu?jenis=piutang", icon: "ledger", color: "green" },
      { label: "Impor Saldo Awal Piutang", href: "/akuntansi/penjualan/impor-saldo-piutang", icon: "inbox", color: "navy" },
      { label: "Pengembalian Kelebihan (Kredit)", href: "/akuntansi/uang-muka#kembali", icon: "send", color: "cyan" },
      { label: "Histori Penjualan Zahir", href: "/akuntansi/histori-zahir?jenis=penjualan", icon: "clock", color: "blue" },
      { label: "Histori Pengiriman Zahir", href: "/akuntansi/histori-zahir?jenis=pengiriman", icon: "clock", color: "navy" },
    ],
  },
  {
    slug: "pembelian",
    title: "Pembelian",
    sub: "Penerimaan barang, faktur pemasok dan pembayaran hutang.",
    tiles: [
      { label: "Permintaan Penawaran", href: "/akuntansi/pesanan-pembelian?jenis=rfq", icon: "mail", color: "blue" },
      { label: "Pesanan Pembelian", href: "/akuntansi/pesanan-pembelian", icon: "clipboard", color: "navy" },
      { label: "Surat Pesanan Barang", href: "/akuntansi/dokumen/surat-pesanan", icon: "mail", color: "orange" },
      { label: "Penerimaan Barang Pembelian", href: "/akuntansi/ops/barang-masuk", icon: "truck", color: "navy" },
      { label: "Invoice Pembelian", href: "/akuntansi/pembelian", icon: "cart", color: "lime", w: 2 },
      { label: "Hutang Usaha", href: "/akuntansi/laporan/hutang", icon: "book", color: "crimson" },
      { label: "Pembayaran Hutang Usaha", href: "/akuntansi/pembayaran", icon: "pay", color: "purple" },
      { label: "Uang Muka Pembelian", href: "/akuntansi/uang-muka?jenis=pembelian", icon: "receive", color: "salmon" },
      { label: "Retur Pembelian", href: "/akuntansi/retur?jenis=pembelian", icon: "undo", color: "brown" },
      { label: "Kartu Hutang", href: "/akuntansi/laporan/kartu?jenis=hutang", icon: "ledger", color: "green" },
      { label: "Impor Saldo Awal Hutang", href: "/akuntansi/pembelian/impor-saldo-hutang", icon: "inbox", color: "navy" },
      { label: "Penerimaan Kembalian (Debit)", href: "/akuntansi/uang-muka?jenis=pembelian#kembali", icon: "send", color: "cyan" },
      { label: "Histori Pembelian Zahir", href: "/akuntansi/histori-zahir?jenis=pembelian", icon: "clock", color: "blue" },
      { label: "Histori Penerimaan Barang Zahir", href: "/akuntansi/histori-zahir?jenis=penerimaan", icon: "clock", color: "navy" },
    ],
  },
  {
    slug: "kas-bank",
    title: "Kas & Bank",
    sub: "Kas masuk, kas keluar, transfer dan rekonsiliasi bank.",
    tiles: [
      { label: "Kas Keluar", href: "/akuntansi/kas?jenis=keluar", icon: "pay", color: "blue", h: 2 },
      { label: "Kas Masuk", href: "/akuntansi/kas?jenis=masuk", icon: "receive", color: "navy", h: 2 },
      { label: "Transfer Kas", href: "/akuntansi/kas?jenis=transfer", icon: "adjust", color: "purple", w: 2 },
      { label: "Giro Masuk", href: "/akuntansi/giro", icon: "doc", color: "lime" },
      { label: "Giro Keluar", href: "/akuntansi/giro?jenis=keluar", icon: "doc", color: "crimson" },
      { label: "Rekonsiliasi Bank", href: "/akuntansi/kas/rekonsiliasi", icon: "checkCheck", color: "salmon", w: 2 },
      { label: "Daftar Kas & Bank", href: "/akuntansi/kas", icon: "cash", color: "cyan", w: 2 },
    ],
  },
  {
    slug: "persediaan",
    title: "Persediaan",
    sub: "Produk, stok per gudang, opname, pindah barang dan produksi.",
    tiles: [
      { label: "Data Produk", href: "/akuntansi/barang", icon: "box", color: "red" },
      { label: "Penyesuaian Stok", href: "/akuntansi/penyesuaian-stok", icon: "adjust", color: "blue" },
      { label: "Rencana Pesanan", href: "/akuntansi/ops/rencana", icon: "calendar", color: "lime" },
      
      
      { label: "Barang Masuk", href: "/akuntansi/ops/barang-masuk", icon: "inbox", color: "orange" },
      
      
    ],
  },
  {
    slug: "lainnya",
    title: "Lainnya",
    sub: "Gaji, kasbon karyawan, pengaturan keuangan dan akun.",
    tiles: [
      { label: "Gaji & Slip Gaji", href: "/akuntansi/gaji", icon: "report", color: "blue", w: 2 },
      { label: "Kasbon Karyawan", href: "/akuntansi/kasbon", icon: "cash", color: "orange" },
      { label: "Pengaturan Keuangan", href: "/akuntansi/pengaturan", icon: "gear", color: "navy" },
      { label: "Tutup Buku & Audit", href: "/akuntansi/tutup-buku", icon: "checkCheck", color: "green", w: 2 },
      { label: "Banding Zahir (PDF)", href: "/akuntansi/banding-zahir", icon: "checkCheck", color: "orange" },
      { label: "Anggaran", href: "/akuntansi/anggaran", icon: "chart", color: "salmon" },
      { label: "Harta Tetap", href: "/akuntansi/harta-tetap", icon: "factory", color: "cyan" },
      { label: "Akun Saya", href: "/akuntansi/profil", icon: "user", color: "purple" },
    ],
  },
];

export const hubBySlug = (slug: string) => HUBS.find((h) => h.slug === slug);

/* ---------------- Pusat Laporan ---------------- */
export type ReportLink = { label: string; href?: string };
export type ReportTab = { name: string; items: ReportLink[] };
export type ReportCat = { key: string; label: string; icon: IconName; color: TileColor; tabs: ReportTab[] };

const ys = () => `${new Date().getFullYear()}-01-01`;

export const REPORT_CATS: ReportCat[] = [
  {
    key: "keuangan",
    label: "Laporan Keuangan",
    icon: "chart",
    color: "blue",
    tabs: [
      {
        name: "Laporan Keuangan",
        items: [
          { label: "Arus Kas - Rangkuman", href: "/akuntansi/laporan/arus-kas" },
          { label: "Arus Kas - Rincian", href: "/akuntansi/laporan/arus-kas-rincian" },
          { label: "Grafik - Laba Rugi - 12 Bulan", href: "/akuntansi" },
          { label: "Laba Rugi - 12 Bulan", href: "/akuntansi/laporan/laba-rugi-12" },
          { label: "Laba Rugi - Anggaran vs Realisasi", href: "/akuntansi/laporan/anggaran?jenis=lr" },
          { label: "Laba Rugi - Per Bulan (bersekat)", href: "/akuntansi/laporan/laba-rugi" },
          { label: "Laba Rugi - Perbandingan 2 Kolom", href: "/akuntansi/laporan/laba-rugi?mode=banding" },
          { label: "Laba Rugi - Years to Date", href: `/akuntansi/laporan/laba-rugi?dari=${ys().slice(0, 7)}` },
          { label: "Laba Rugi Standar (satu bulan)", href: `/akuntansi/laporan/laba-rugi?dari=${new Date().toISOString().slice(0, 7)}` },
          { label: "Neraca - 12 Bulan", href: "/akuntansi/laporan/neraca-12" },
          { label: "Neraca - Anggaran vs Realisasi", href: "/akuntansi/laporan/anggaran?jenis=neraca" },
          { label: "Neraca - Per Akhir Bulan (bersekat)", href: "/akuntansi/laporan/neraca" },
          { label: "Neraca - Perbandingan 2 Kolom", href: "/akuntansi/laporan/neraca?mode=banding" },
          { label: "Neraca Saldo", href: "/akuntansi/laporan/neraca-saldo" },
          { label: "Neraca Standar (satu bulan)", href: `/akuntansi/laporan/neraca?dari=${new Date().toISOString().slice(0, 7)}` },
        ],
      },
      {
        name: "Buku Besar",
        items: [
          { label: "Buku Besar - Standar", href: "/akuntansi/laporan/buku-besar" },
          { label: "Buku Besar - Mutasi", href: "/akuntansi/laporan/buku-besar-mutasi" },
          { label: "Daftar Jurnal - Semua Transaksi", href: "/akuntansi/jurnal" },
          { label: "Daftar Rekening", href: "/akuntansi/akun" },
          { label: "Jejak Audit - Rangkuman", href: "/akuntansi/laporan/jejak-audit" },
          { label: "Jejak Audit - Rincian", href: "/akuntansi/laporan/jejak-audit?mode=rincian" },
          { label: "Jurnal Umum", href: "/akuntansi/jurnal" },
        ],
      },
      {
        name: "Kas Dan Bank",
        items: [
          { label: "Jurnal - Kas Keluar", href: "/akuntansi/kas?jenis=keluar" },
          { label: "Jurnal - Kas Masuk", href: "/akuntansi/kas?jenis=masuk" },
          { label: "Jurnal - Transfer Kas", href: "/akuntansi/kas?jenis=transfer" },
          { label: "Rekonsiliasi Bank", href: "/akuntansi/kas/rekonsiliasi" },
        ],
      },
    ],
  },
  {
    key: "penjualan",
    label: "Laporan Penjualan dan Piutang",
    icon: "invoice",
    color: "navy",
    tabs: [
      {
        name: "Penjualan",
        items: [
          { label: "eFaktur Penjualan", href: "/akuntansi/laporan/efaktur" },
          { label: "Jurnal - Penjualan", href: "/akuntansi/penjualan" },
          { label: "Penawaran Harga - Rangkuman", href: "/akuntansi/ops/penawaran" },
          { label: "Order Penjualan (PO) - Rangkuman", href: "/akuntansi/ops/order" },
          { label: "Invoice Penjualan Operasional (IB/IBN)", href: "/akuntansi/ops/invoice" },
          { label: "Pengiriman Barang - Rangkuman", href: "/akuntansi/ops/pengiriman" },
          { label: "Pengiriman Barang - Status", href: "/akuntansi/ops/pengiriman?status=berangkat" },
          { label: "Penjualan - Rangkuman", href: "/akuntansi/laporan/penjualan" },
          { label: "Penjualan Per Pelanggan - Rangkuman", href: "/akuntansi/laporan/per-kontak?jenis=penjualan" },
          { label: "Penjualan Per Pelanggan - Rincian", href: "/akuntansi/laporan/per-kontak?jenis=penjualan&rinci=1" },
          { label: "Penjualan Per Barang", href: "/akuntansi/laporan/penjualan" },
          
          { label: "Retur Penjualan - Rangkuman", href: "/akuntansi/retur" },
          { label: "Rekap Pelanggan", href: "/akuntansi/laporan/per-kontak?jenis=penjualan" },
        ],
      },
      {
        name: "Piutang Usaha",
        items: [
          { label: "Kartu Piutang - Mata Uang Dasar", href: "/akuntansi/laporan/kartu?jenis=piutang" },
          { label: "Mutasi Piutang - Mata Uang Dasar", href: "/akuntansi/laporan/kartu?jenis=piutang&mode=mutasi" },
          { label: "Pembayaran Pelanggan - Mata Uang Dasar", href: "/akuntansi/penerimaan" },
          { label: "Piutang Usaha Per Pelanggan - Rincian", href: "/akuntansi/laporan/piutang" },
          
          { label: "Surat Tagihan Untuk Pelanggan", href: "/akuntansi/laporan/surat-tagihan" },
        ],
      },
    ],
  },
  {
    key: "pembelian",
    label: "Laporan Pembelian Hutang",
    icon: "cart",
    color: "green",
    tabs: [
      {
        name: "Pembelian",
        items: [
          { label: "Jurnal - Pembelian", href: "/akuntansi/pembelian" },
          { label: "Pembelian - Rangkuman", href: "/akuntansi/pembelian" },
          { label: "Pembelian per Pemasok - Rangkuman", href: "/akuntansi/laporan/per-kontak?jenis=pembelian" },
          { label: "Pembelian per Pemasok - Rincian", href: "/akuntansi/laporan/per-kontak?jenis=pembelian&rinci=1" },
          { label: "Penerimaan Barang Pembelian", href: "/akuntansi/ops/barang-masuk" },
          { label: "Pesanan Pembelian - Rangkuman", href: "/akuntansi/pesanan-pembelian" },
          { label: "Permintaan Penawaran - Rangkuman", href: "/akuntansi/pesanan-pembelian?jenis=rfq" },
          { label: "Retur Pembelian - Rangkuman", href: "/akuntansi/retur?jenis=pembelian" },
          { label: "Uang Muka Pemasok", href: "/akuntansi/uang-muka?jenis=pembelian" },
        ],
      },
      {
        name: "Hutang Usaha",
        items: [
          { label: "Kartu Hutang - Mata Uang Dasar", href: "/akuntansi/laporan/kartu?jenis=hutang" },
          { label: "Mutasi Hutang - Mata Uang Dasar", href: "/akuntansi/laporan/kartu?jenis=hutang&mode=mutasi" },
          { label: "Pembayaran Hutang - Mata Uang Dasar", href: "/akuntansi/pembayaran" },
          { label: "Rangkuman Hutang - Mata Uang Dasar", href: "/akuntansi/laporan/hutang" },
          { label: "Rincian Hutang - Mata Uang Dasar", href: "/akuntansi/laporan/hutang" },
        ],
      },
    ],
  },
  {
    key: "barang",
    label: "Laporan Barang",
    icon: "box",
    color: "orange",
    tabs: [
      {
        name: "Persediaan",
        items: [
          { label: "Barang Terjual", href: "/akuntansi/laporan/penjualan" },
          { label: "Daftar Barang - Umum", href: "/akuntansi/barang" },
          { label: "Daftar Harga Jual Barang", href: "/akuntansi/barang" },
          
          { label: "Barang Keluar (Pengiriman)", href: "/akuntansi/ops/pengiriman" },
          { label: "Barang Masuk (Penerimaan)", href: "/akuntansi/ops/barang-masuk" },
        ],
      },
      {
        name: "Analisa Produk",
        items: [
          { label: "Barang Paling Laris", href: "/akuntansi/laporan/penjualan" },
          
          { label: "Penjualan Per Pelanggan", href: "/akuntansi/laporan/per-kontak?jenis=penjualan&rinci=1" },
          
        ],
      },
    ],
  },
  {
    key: "lainnya",
    label: "Laporan Lainnya",
    icon: "report",
    color: "lime",
    tabs: [
      { name: "Proyek", items: [{ label: "Daftar Proyek", href: "/akuntansi/data/proyek" }, { label: "Laba Rugi Proyek", href: "/akuntansi/laporan/proyek" }, { label: "Laba Rugi Departemen", href: "/akuntansi/laporan/proyek?jenis=departemen" }] },
      { name: "Harta Tetap", items: [{ label: "Analisa Penyusutan Harta Tetap", href: "/akuntansi/laporan/harta-tetap?mode=analisa" }, { label: "Analisa Penyusutan Per Kelompok Harta Tetap", href: "/akuntansi/laporan/harta-tetap?mode=kelompok" }, { label: "Daftar Harta Tetap", href: "/akuntansi/laporan/harta-tetap" }, { label: "Kode Rekening Harta Tetap", href: "/akuntansi/laporan/harta-tetap?mode=rekening" }] },
      { name: "Nama Dan Alamat", items: [{ label: "Daftar Nama Alamat", href: "/akuntansi/kontak" }] },
      { name: "Karyawan", items: [{ label: "Gaji & Slip Gaji", href: "/akuntansi/gaji" }, { label: "Kasbon Karyawan", href: "/akuntansi/kasbon" }] },
    ],
  },
];
