"use client";

// Akun hanya-lihat (mis. pimpinan di Keuangan / Situs / Anak Perusahaan): catatan tetap di atas konten,
// dan pesan jelas bila baru saja mencoba mengubah data (?e=lihat dari lib/auth.ts readOnlyDenied).
import { useSearchParams } from "next/navigation";

export function ReadOnlyNotice({ readOnly, appName, except = "" }: { readOnly: boolean; appName: string; except?: string }) {
  const e = useSearchParams().get("e");
  if (e === "penjualan") return <p className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>Akun Anda di Keuangan hanya untuk penawaran, invoice, DO, dan surat jalan. Bagian lain tidak bisa dibuka.</p>;
  const tried = e === "lihat";
  if (!readOnly && !tried) return null;
  return (
    <p className={`alert ${tried ? "alert-error" : "alert-warn"}`} role={tried ? "alert" : "status"} style={{ marginBottom: 14 }}>
      {tried
        ? `Perubahan tidak disimpan: akun Anda hanya bisa melihat data di ${appName}.`
        : `Mode lihat saja: Anda bisa membuka semua data ${appName}, tetapi tidak bisa mengubahnya${except ? ` (kecuali ${except})` : ""}.`}
    </p>
  );
}
