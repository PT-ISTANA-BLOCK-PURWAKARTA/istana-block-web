import "@/app/panel.css";
import type { Metadata } from "next";
import { internalPwa } from "@/lib/pwa";


export const dynamic = "force-dynamic";

// Sama dengan aplikasi lain (Keuangan, Operasional, Situs): gaya panel dimuat di akar aplikasi, supaya Anak Perusahaan
// tetap rapi bila dibuka langsung (bukan pindah dari aplikasi lain).
export const metadata: Metadata = internalPwa; // dapat dipasang sebagai aplikasi (desktop & HP)

export default function AnakUsahaRootLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
