import { INTERNAL_MANIFEST, manifestResponse } from "@/lib/pwa";

// Manifest situs publik = manifest aplikasi Internal (permintaan pemilik 03/12/2026): dipasang dari halaman mana pun
// (desktop atau HP) yang terpasang selalu "Istana Block Internal" dan langsung membuka /internal, bukan website.
// Tetap berupa route (bukan manifest.ts) supaya layout Sopir bisa memakai manifest-nya sendiri (lihat src/lib/pwa.ts).
export const dynamic = "force-static";
export const GET = () => manifestResponse(INTERNAL_MANIFEST);
