-- Anak Perusahaan · U-Ditch (keputusan pemilik 29/11/2026): hutang U-Ditch (dicatat Lina, pembayaran keluar dari saldo Lina),
-- bahan baku IBN (dibeli Lina: masuk stok IB / langsung ke tamu; keluar lewat surat jalan atau dipakai produksi),
-- slip gaji per unit (ib / uditch; slip U-Ditch dibayar dari saldo Lina). Rollback: drizzle/down/0029_uditch_ibn.sql.
CREATE TABLE `ops_uditch_debts` (
	`id` text PRIMARY KEY NOT NULL,
	`debt_date` text NOT NULL,
	`supplier` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`amount` real DEFAULT 0 NOT NULL,
	`due_date` text,
	`category` text,
	`note` text DEFAULT '' NOT NULL,
	`source_key` text,
	`created_by` integer,
	`created_by_name` text,
	`updated_by_name` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE INDEX `ops_uditch_debts_date_idx` ON `ops_uditch_debts` (`debt_date`);
CREATE UNIQUE INDEX `ops_uditch_debts_src_uq` ON `ops_uditch_debts` (`source_key`) WHERE `source_key` IS NOT NULL;
CREATE TABLE `ops_uditch_debt_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`debt_id` text NOT NULL,
	`pay_date` text NOT NULL,
	`amount` real DEFAULT 0 NOT NULL,
	`account` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_by_name` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE INDEX `ops_uditch_debt_pay_idx` ON `ops_uditch_debt_payments` (`debt_id`);
CREATE TABLE `ops_ibn_materials` (
	`id` text PRIMARY KEY NOT NULL,
	`move_date` text NOT NULL,
	`direction` text NOT NULL,
	`kind` text NOT NULL,
	`material` text NOT NULL,
	`quantity` real DEFAULT 0 NOT NULL,
	`unit` text DEFAULT 'm³' NOT NULL,
	`price` real DEFAULT 0 NOT NULL,
	`total` real DEFAULT 0 NOT NULL,
	`supplier` text,
	`for_product` text,
	`customer_name` text,
	`sj_number` text,
	`pay_account` text,
	`category` text,
	`note` text DEFAULT '' NOT NULL,
	`receipt_id` text,
	`created_by` integer,
	`created_by_name` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE INDEX `ops_ibn_mat_date_idx` ON `ops_ibn_materials` (`move_date`);
ALTER TABLE `ops_payslips` ADD `unit` text DEFAULT 'ib' NOT NULL;
