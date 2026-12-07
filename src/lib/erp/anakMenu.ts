// Menu ubin Anak Perusahaan (gaya Zahir, sama dengan menu Keuangan): Ekspedisi Istana Block, Proyek U-Ditch, dan IBN
// (CV. Istana Bangun Nusantara — dipisah dari U-Ditch atas permintaan pemilik 01/12/2026, punya buku kas sendiri).
// Tiap bagian hanya untuk pemegang izinnya: Ekspedisi = PIC Kendaraan (Cepi) + Keuangan, U-Ditch = PIC U-Ditch (Lina) + Keuangan.
import type { Hub } from "@/lib/erp/zahirMenu";
import type { Perm } from "@/lib/roles";

export type AnakHub = Hub & { perms: Perm[] };

export const ANAK_HUBS: AnakHub[] = [
  {
    slug: "ekspedisi",
    title: "Ekspedisi Istana Block",
    sub: "PIC Kendaraan: biaya armada per mobil, invoice angkutan, Dana Cepi (setoran, Pinjaman IB, Pinjaman lain), hutang piutang Ekspedisi, Piutang Cepi, kasbon sopir.",
    perms: ["ekspedisi", "lihat_anak"],
    tiles: [
      { label: "Biaya Armada", href: "/anak-usaha/biaya-armada", icon: "car", color: "blue", w: 2 },
      { label: "Kendaraan Bertugas", href: "/anak-usaha/kendaraan-bertugas", icon: "truck", color: "lime" },
      { label: "Invoice Angkutan", href: "/anak-usaha/invoice-angkutan", icon: "invoice", color: "red", h: 2 },
      { label: "Invoice Angkutan Baru", href: "/anak-usaha/invoice-angkutan/baru", icon: "pencil", color: "navy" },
      { label: "Dana Cepi", href: "/anak-usaha/dana-cepi", icon: "pay", color: "green" },
      { label: "Hutang Piutang Ekspedisi", href: "/anak-usaha/hutang-piutang-ekspedisi", icon: "ledger", color: "crimson" },
      { label: "Piutang Cepi", href: "/anak-usaha/piutang-cepi", icon: "ledger", color: "purple" },
      { label: "Kasbon Sopir", href: "/anak-usaha/kasbon-sopir", icon: "cash", color: "orange" },
    ],
  },
  {
    slug: "uditch",
    title: "Proyek U-Ditch",
    sub: "Invoice U-Ditch, surat jalan, hutang piutang, slip gaji & mix design U-Ditch — terpisah dari keuangan IB. Pembayaran masuk saldo Lina di Operational U-Ditch.",
    perms: ["uditch", "lihat_anak"],
    tiles: [
      { label: "Operational U-Ditch", href: "/anak-usaha/uditch", icon: "book", color: "blue", w: 2 },
      { label: "Invoice U-Ditch", href: "/anak-usaha/invoice-uditch", icon: "invoice", color: "crimson", h: 2 },
      { label: "Kas Keluar U-Ditch", href: "/anak-usaha/uditch/kas?jenis=keluar", icon: "pay", color: "navy" },
      { label: "Kas Masuk U-Ditch", href: "/anak-usaha/uditch/kas?jenis=masuk", icon: "receive", color: "green" },
      { label: "Tarik Tunai U-Ditch", href: "/anak-usaha/uditch/tarik", icon: "cash", color: "cyan" },
      { label: "Hutang Piutang U-Ditch", href: "/anak-usaha/hutang-piutang", icon: "ledger", color: "purple" },
      { label: "Bahan Baku & Stok U-Ditch", href: "/anak-usaha/stok-uditch", icon: "sand", color: "brown", w: 2 },
      { label: "Slip Gaji U-Ditch", href: "/anak-usaha/gaji", icon: "pay", color: "orange" },
      { label: "Mix Design U-Ditch", href: "/anak-usaha/mix-design", icon: "flask", color: "cyan" },
      { label: "Surat Jalan U-Ditch", href: "/anak-usaha/surat-jalan-uditch", icon: "truckGo", color: "green" },
      { label: "Kendaraan Bertugas (Ekspedisi IB)", href: "/anak-usaha/kendaraan-bertugas", icon: "truck", color: "lime" },
    ],
  },
  {
    slug: "ibn",
    title: "IBN · CV. Istana Bangun Nusantara",
    sub: "Buku kas IBN sendiri (Kas Masuk / Kas Keluar per akun, gaya Zahir), invoice IBN, bahan baku & surat jalan IBN — terpisah dari U-Ditch dan keuangan IB.",
    perms: ["uditch", "lihat_anak"],
    tiles: [
      { label: "Buku Kas IBN", href: "/anak-usaha/ibn", icon: "book", color: "blue", w: 2 },
      { label: "Invoice IBN", href: "/anak-usaha/invoice-ibn", icon: "invoice", color: "crimson", h: 2 },
      { label: "Kas Keluar IBN", href: "/anak-usaha/ibn/kas?jenis=keluar", icon: "pay", color: "navy" },
      { label: "Kas Masuk IBN", href: "/anak-usaha/ibn/kas?jenis=masuk", icon: "receive", color: "green" },
      { label: "Tarik Tunai IBN", href: "/anak-usaha/ibn/tarik", icon: "cash", color: "cyan" },
      { label: "Bahan Baku IBN", href: "/anak-usaha/bahan-baku", icon: "sand", color: "brown", w: 2 },
      { label: "Surat Jalan IBN", href: "/anak-usaha/surat-jalan-ibn", icon: "truck", color: "lime" },
      { label: "Kendaraan Bertugas (Ekspedisi IB)", href: "/anak-usaha/kendaraan-bertugas", icon: "truck", color: "cyan" },
    ],
  },
];

export const anakHub = (slug: string) => ANAK_HUBS.find((h) => h.slug === slug);
