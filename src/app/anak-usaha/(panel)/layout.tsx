import type { Metadata } from "next";
import { PanelShell, type ShellItem } from "@/components/panel/PanelShell";
import { requireModule } from "@/lib/auth";
import type { Perm } from "@/lib/roles";

export const metadata: Metadata = { title: { default: "Anak Perusahaan", template: "%s · Anak Perusahaan Istana Block" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Anak perusahaan, terpisah dari Operasional Pabrik & keuangan IB: Ekspedisi Istana Block (PIC Kendaraan: Cepi),
// Proyek U-Ditch & IBN (CV. Istana Bangun Nusantara, PIC: Lina). Memakai navbar atas horizontal & kartu bento tema Istana Block.
// Keuangan IB tidak lagi membuka Anak Perusahaan (keputusan pemilik 07/12); pimpinan melihat lewat "lihat_anak".
const EKSPEDISI: Perm[] = ["ekspedisi", "lihat_anak"];
const UDITCH: Perm[] = ["uditch", "lihat_anak"];
const BERTUGAS: Perm[] = ["ekspedisi", "uditch", "lihat_anak"];
const ITEMS: ShellItem[] = [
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

export default async function AnakUsahaLayout({ children }: { children: React.ReactNode }) {
  const user = await requireModule("anak");
  return (
    <PanelShell module="anak" tag="Anak Perusahaan" items={ITEMS} user={user} layout="top">
      {children}
    </PanelShell>
  );
}
