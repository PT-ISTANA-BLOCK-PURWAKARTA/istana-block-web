import "@/app/panel.css";
import type { Metadata } from "next";
import { internalPwa } from "@/lib/pwa";


export const metadata: Metadata = internalPwa; // dapat dipasang sebagai aplikasi (desktop & HP)

export default function InternalRootLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
