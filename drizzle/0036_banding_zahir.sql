-- Banding Zahir (permintaan pemilik 03/12/2026): unggah PDF laporan Zahir (piutang / hutang per faktur, saldo akun),
-- dibandingkan dengan data istanablock.com, tiap selisih bisa direview (sudah dicek / perlu koreksi + catatan).
-- Rollback: drizzle/down/0036_banding_zahir.sql.
CREATE TABLE `zh_compare_runs` (
  `id` text PRIMARY KEY NOT NULL,
  `kind` text NOT NULL,
  `title` text DEFAULT '' NOT NULL,
  `as_of` text NOT NULL,
  `file_name` text DEFAULT '' NOT NULL,
  `zahir_total` real DEFAULT 0 NOT NULL,
  `web_total` real DEFAULT 0 NOT NULL,
  `counts` text DEFAULT '{}' NOT NULL,
  `created_by` integer,
  `created_by_name` text,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE INDEX `zh_compare_runs_date_idx` ON `zh_compare_runs` (`created_at`);
CREATE TABLE `zh_compare_items` (
  `id` text PRIMARY KEY NOT NULL,
  `run_id` text NOT NULL,
  `sort` integer DEFAULT 0 NOT NULL,
  `status` text NOT NULL,
  `key` text NOT NULL,
  `label` text DEFAULT '' NOT NULL,
  `party` text DEFAULT '' NOT NULL,
  `zahir` real,
  `web` real,
  `diff` real DEFAULT 0 NOT NULL,
  `web_ref` text,
  `web_link` text,
  `review` text DEFAULT 'belum' NOT NULL,
  `note` text DEFAULT '' NOT NULL,
  `reviewed_by_name` text,
  `reviewed_at` integer
);
CREATE INDEX `zh_compare_items_run_idx` ON `zh_compare_items` (`run_id`, `sort`);
