import "@/app/panel.css";
import type { Metadata } from "next";
import { sopirPwa } from "@/lib/pwa";


export const dynamic = "force-dynamic";

export const metadata: Metadata = sopirPwa; // aplikasi Sopir ringan, dapat dipasang di HP

export default function SopirRootLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
