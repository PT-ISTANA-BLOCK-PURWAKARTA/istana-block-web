// Jalur dana masuk Dana Cepi (keputusan pemilik 30/11/2026):
// - setoran: kiriman kantor untuk operasional mobil (hanya Keuangan, seperti sebelumnya);
// - pinjaman_ib: Cepi meminjam dana IB → otomatis "Pinjam dana" di Piutang Cepi (hanya Keuangan);
// - pinjaman_lain: pinjaman dari pihak lain → otomatis hutang di Hutang Piutang Ekspedisi (Cepi atau Keuangan).
export const DANA_CEPI_KINDS = { setoran: "Setoran kantor", pinjaman_ib: "Pinjaman IB", pinjaman_lain: "Pinjaman lain" } as const;
export type DanaCepiKind = keyof typeof DANA_CEPI_KINDS;

/** Pembayaran hutang Ekspedisi: dari Dana Cepi (mengurangi saldo) atau dibayar kantor IB (tidak mengubah Dana Cepi). */
export const EKSPEDISI_PAY_ACCOUNTS = [
  { value: "dana_cepi", label: "Dana Cepi" },
  { value: "kantor_ib", label: "Dibayar kantor IB" },
] as const;
export const isEkspedisiPayAccount = (v: string) => v === "dana_cepi" || v === "kantor_ib";
