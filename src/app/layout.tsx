import type { Metadata, Viewport } from "next";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "./globals.css";
import "./ui.css";
import { getEnv } from "@/db";
import { indexingOn } from "@/lib/host";

export async function generateMetadata(): Promise<Metadata> {
  const env = await getEnv();
  return {
    metadataBase: new URL(env.SITE_URL || "http://localhost:3000"),
    title: { default: "Istana Block Purwakarta", template: "%s | Istana Block Purwakarta" },
    applicationName: "Istana Block Purwakarta",
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [
        { url: "/icon-192.webp", sizes: "192x192", type: "image/webp" },
        { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: [{ url: "/icon-192.png", sizes: "192x192" }],
    },
    // Gambar cadangan untuk halaman tanpa openGraph sendiri (/produk, /kontak, /area-pengiriman, /paket-proyek,
    // /artikel). Halaman yang mendefinisikan openGraph menggantikan seluruh objek ini, jadi tidak tertimpa.
    openGraph: {
      siteName: "Istana Block Purwakarta",
      locale: "id_ID",
      type: "website",
      images: [
        {
          url: "/og-default.webp",
          width: 1200,
          height: 630,
          type: "image/webp",
          alt: "Mesin cetak paving di pabrik Istana Block Purwakarta dengan paving yang baru dicetak",
        },
        {
          url: "/og-default.jpg",
          width: 1200,
          height: 630,
          type: "image/jpeg",
          alt: "Mesin cetak paving di pabrik Istana Block Purwakarta dengan paving yang baru dicetak",
        },
      ],
    },
    // Gambar twitter:image diambil Next dari openGraph.images halaman yang sama.
    twitter: { card: "summary_large_image" },
    verification: {
      google: "K4Ff9MpaPeTTBDTHWSoS8-9t6OWJSLRxpfvqZ5AiYVw",
    },
    // Demo tetap noindex. Situs publik mengizinkan pratinjau gambar besar dan cuplikan tanpa batas di hasil
    // pencarian. Layout panel dan halaman 404/cetak menimpa seluruh objek robots dengan index:false sendiri.
    robots:
      env.DEMO_MODE === "1" || !indexingOn(env.SEARCH_INDEXING)
        ? { index: false, follow: false }
        : { index: true, follow: true, googleBot: { "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
  };
}

export const viewport: Viewport = { themeColor: "#0E2A6B" };

// Dalam aplikasi terpasang (PWA, display-mode standalone) halaman website publik tidak ditampilkan: langsung ke /internal.
// Aplikasi kerja (internal, operasional, keuangan, anak usaha, situs, sopir) dan berkas tetap bisa dibuka.
const STANDALONE_GUARD = `(function(){try{var s=window.matchMedia("(display-mode: standalone)").matches||window.matchMedia("(display-mode: window-controls-overlay)").matches||navigator.standalone===true;if(!s)return;if(!/^\\/(internal|operasional|akuntansi|anak-usaha|situs|sopir|kiriman|media|api|keuangan)(\\/|$)/.test(location.pathname))location.replace("/internal");}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const env = await getEnv();
  return (
    <html lang="id">
      <head>
        <script dangerouslySetInnerHTML={{ __html: STANDALONE_GUARD }} />
      </head>
      <body>
        {env.DEMO_MODE === "1" && (
          <div className="demo-strip no-print" role="note">
            <b>Versi demo</b> · semua pesanan, faktur, dan laporan di sini adalah data contoh fiktif. Situs resmi: istanablock.com
          </div>
        )}
        {children}
      </body>
    </html>
  );
}
