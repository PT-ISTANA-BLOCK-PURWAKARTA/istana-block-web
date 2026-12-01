const TONES = { good: "badge-on", warn: "badge-warn", bad: "badge-danger", neutral: "badge-off" } as const;

const TONE_OF: Record<string, keyof typeof TONES> = {
  LULUS: "good", "TIDAK LULUS": "bad", Sesuai: "good", "Tidak Sesuai": "bad", "Perlu Perbaikan": "warn", Tercapai: "good", "Tidak Tercapai": "warn",
  TERCAPAI: "good", "BELUM TERCAPAI": "bad", "BELUM DIISI": "neutral",
  Open: "warn", Closed: "good", TERLAMBAT: "bad", SEGERA: "warn", Terjadwal: "good", "Tepat waktu": "good", "Selesai terlambat": "warn", Berjalan: "neutral", Selesai: "good",
  "Baik - Disetujui (AVL)": "good", "Cukup - Perlu Pembinaan": "warn", "Kurang - Evaluasi Ulang": "bad", Diterima: "good", "Diterima Bersyarat": "warn", "Ditolak/Retur": "bad",
  Normal: "good", Asam: "bad", Basa: "bad", "Di bawah standar": "bad", "Di atas standar": "bad", Baik: "good", Tidak: "bad", "Rusak/Berhenti": "bad",
  // F-IB-10 permintaan bahan & alat.
  Tersedia: "good", Kurang: "warn", Pending: "warn", Ditolak: "bad", "Tidak Tersedia": "bad",
};

/** Nada status baris (F-IB-10: Diterima/Selesai/Tersedia = hijau, Ditolak/Tidak Tersedia = merah) untuk sorotan baris & keterangan. */
export function rowTone(code: string, values: Record<string, unknown>): "good" | "bad" | "warn" | null {
  if (code !== "F-IB-10") return null;
  const t = TONE_OF[String(values.status ?? "")];
  return t === "good" || t === "bad" || t === "warn" ? t : null;
}
export const ROW_BG = { good: "#ecfdf3", bad: "#fef2f2", warn: "#fffbeb" } as const;
export const NOTE_STYLE = { good: { background: "#d1fadf", color: "#05603a" }, bad: { background: "#fee4e2", color: "#b42318" }, warn: { background: "#fef0c7", color: "#93370d" } } as const;

/** Teks status berwarna (lencana) untuk nilai status yang dikenal; teks lain tampil biasa. */
export function Chip({ text }: { text: string }) {
  const tone = TONE_OF[text];
  return tone ? <span className={`badge ${TONES[tone]}`}>{text}</span> : <>{text}</>;
}
