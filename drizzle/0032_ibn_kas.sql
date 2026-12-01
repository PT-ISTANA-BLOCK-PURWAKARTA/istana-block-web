-- Anak Perusahaan · IBN (CV. Istana Bangun Nusantara) terpisah dari Proyek U-Ditch (permintaan pemilik 01/12/2026):
-- buku kas IBN sendiri (Kas Masuk / Kas Keluar gaya Zahir) dengan akun IBN. Data lama dari "REPORT CASH FLOW IBN 2026.xlsx".
-- Rollback: drizzle/down/0032_ibn_kas.sql.
CREATE TABLE `ops_ibn_cash` (
  `id` text PRIMARY KEY NOT NULL,
  `entry_date` text NOT NULL,
  `account` text DEFAULT 'kas_ibn' NOT NULL,
  `direction` text NOT NULL,
  `akun` text,
  `item` text DEFAULT '' NOT NULL,
  `party` text,
  `pic` text,
  `total` real DEFAULT 0 NOT NULL,
  `note` text,
  `service` integer DEFAULT 0 NOT NULL,
  `source_key` text,
  `sort` integer DEFAULT 0 NOT NULL,
  `created_by` integer,
  `created_by_name` text,
  `updated_by_name` text,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  `updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE INDEX `ops_ibn_cash_date_idx` ON `ops_ibn_cash` (`entry_date`, `sort`);
CREATE INDEX `ops_ibn_cash_akun_idx` ON `ops_ibn_cash` (`akun`);
CREATE UNIQUE INDEX `ops_ibn_cash_source_uq` ON `ops_ibn_cash` (`source_key`);
