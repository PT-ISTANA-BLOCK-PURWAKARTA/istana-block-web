-- Uji tekan R&D / percobaan (28/12/2026, sama dengan app kirim 0146): menu sendiri, tetap tercatat di F-IB-04 (kolom R&D),
-- tidak dihitung di Sasaran Mutu dan tidak disarankan sebagai NCR. Diterapkan lewat `wrangler d1 execute` SEBELUM deploy (d1_migrations web tidak lengkap).
ALTER TABLE `qc_strength_tests` ADD `is_rnd` integer DEFAULT false NOT NULL;
