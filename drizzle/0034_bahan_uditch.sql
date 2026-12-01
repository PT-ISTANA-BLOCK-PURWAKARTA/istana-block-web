-- Bahan Baku & Stok U-Ditch (permintaan pemilik 01/12/2026): Lina mencatat pembelian bahan baku U-Ditch (stok masuk; dibayar
-- TF/Cash Lina → Operational U-Ditch, tempo → Hutang U-Ditch), pemakaian produksi (keluar), dan koreksi hitung fisik.
-- Stok = masuk − keluar per bahan + satuan. Rollback: drizzle/down/0034_bahan_uditch.sql.
CREATE TABLE `ops_uditch_materials` (
  `id` text PRIMARY KEY NOT NULL,
  `move_date` text NOT NULL,
  `kind` text NOT NULL,
  `material` text NOT NULL,
  `quantity` real NOT NULL,
  `unit` text NOT NULL,
  `price` real DEFAULT 0 NOT NULL,
  `total` real DEFAULT 0 NOT NULL,
  `supplier` text,
  `for_product` text,
  `pay_account` text,
  `category` text,
  `note` text DEFAULT '' NOT NULL,
  `created_by` integer,
  `created_by_name` text,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  `updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE INDEX `ops_uditch_materials_date_idx` ON `ops_uditch_materials` (`move_date`);
