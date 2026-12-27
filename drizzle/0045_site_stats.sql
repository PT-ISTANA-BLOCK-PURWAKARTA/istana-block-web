-- Hitungan harian pengunjung situs & klik WhatsApp (27/12/2026). Tabel baru, tidak mengubah data lama.
-- Diterapkan lewat `wrangler d1 execute` SEBELUM deploy (d1_migrations web tidak lengkap).
CREATE TABLE IF NOT EXISTS `site_stats` (
	`day` text NOT NULL,
	`kind` text NOT NULL,
	`path` text NOT NULL,
	`source` text NOT NULL,
	`n` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`day`, `kind`, `path`, `source`)
);
