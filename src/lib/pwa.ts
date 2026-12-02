import type { Metadata } from "next";

// Dua aplikasi yang bisa dipasang (PWA, permintaan pemilik 02/12/2026): "Istana Block Internal" (kantor, desktop & HP) dan
// "Istana Block Sopir" (ringan, khusus HP sopir). Manifest masing-masing punya id & scope sendiri supaya terpasang terpisah.
const ICONS = [
  { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
];

export const INTERNAL_MANIFEST = {
  id: "/internal",
  name: "Istana Block Internal",
  short_name: "IB Internal",
  description: "Aplikasi kerja internal PT. Istana Block Purwakarta: operasional, keuangan, anak perusahaan.",
  start_url: "/internal",
  scope: "/",
  display: "standalone",
  background_color: "#0E2A6B",
  theme_color: "#0E2A6B",
  lang: "id",
  icons: ICONS,
};

export const SOPIR_MANIFEST = {
  id: "/sopir",
  name: "Istana Block Sopir",
  short_name: "Sopir IB",
  description: "Tugas antar sopir PT. Istana Block Purwakarta.",
  start_url: "/sopir",
  scope: "/sopir",
  display: "standalone",
  orientation: "portrait",
  background_color: "#0E2A6B",
  theme_color: "#0E2A6B",
  lang: "id",
  icons: ICONS,
};

/** Metadata untuk aplikasi internal (hub, Operasional, Keuangan, Anak Perusahaan, Situs). */
export const internalPwa: Pick<Metadata, "manifest" | "appleWebApp"> = {
  manifest: "/manifest-internal.webmanifest",
  appleWebApp: { capable: true, title: "IB Internal", statusBarStyle: "black-translucent" },
};

export const sopirPwa: Pick<Metadata, "manifest" | "appleWebApp"> = {
  manifest: "/manifest-sopir.webmanifest",
  appleWebApp: { capable: true, title: "Sopir IB", statusBarStyle: "black-translucent" },
};

export const manifestResponse = (body: object) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "public, max-age=3600" } });
