"use client";

// Kesalahan di halaman Email ditampilkan ramah (bukan layar putih "Application error"), dengan pesan & kode untuk dilaporkan.
import Link from "next/link";

export default function EmailError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="admin-card" style={{ maxWidth: 640, margin: "24px auto" }}>
      <h1>Email belum bisa dibuka</h1>
      <p>Terjadi kesalahan saat memuat atau mengirim email. Coba lagi; bila tetap muncul, kirim tangkapan layar ini ke IT.</p>
      <p className="small muted" style={{ wordBreak: "break-word" }}>{error.message || "Kesalahan tidak dikenal"}{error.digest ? ` · kode ${error.digest}` : ""}</p>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => reset()}>Coba lagi</button>
        <Link href="/internal/email" className="btn btn-ghost btn-sm">Kembali ke Kotak masuk</Link>
      </div>
    </section>
  );
}
