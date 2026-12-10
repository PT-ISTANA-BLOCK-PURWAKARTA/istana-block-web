-- DO (Delivery Order) toko / material, tempo (permintaan pemilik 10/12/2026): satu DO per toko/perusahaan, ambil barang bertahap lewat surat jalan (log ambil barang).
-- Rollback: drizzle/down/0041_delivery_orders.sql.
CREATE TABLE `ops_delivery_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`number` text NOT NULL,
	`do_date` text NOT NULL,
	`customer_name` text NOT NULL,
	`customer_phone` text,
	`address` text,
	`terms` text,
	`items` text DEFAULT '[]' NOT NULL,
	`note` text,
	`status` text DEFAULT 'aktif' NOT NULL,
	`created_by` integer,
	`created_by_name` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX `ops_do_number_uq` ON `ops_delivery_orders` (`number`);--> statement-breakpoint
ALTER TABLE `ops_deliveries` ADD `do_id` text;--> statement-breakpoint
CREATE INDEX `ops_deliveries_do_idx` ON `ops_deliveries` (`do_id`);
