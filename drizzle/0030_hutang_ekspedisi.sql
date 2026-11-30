-- Anak Perusahaan · Ekspedisi (keputusan pemilik 30/11/2026): Hutang Piutang Ekspedisi seperti U-Ditch, dan jalur dana masuk
-- Dana Cepi dari Pinjaman IB (→ Piutang Cepi) / Pinjaman lain (→ hutang Ekspedisi). Rollback: drizzle/down/0030_hutang_ekspedisi.sql.
ALTER TABLE `ops_uditch_debts` ADD `unit` text DEFAULT 'uditch' NOT NULL;
CREATE INDEX `ops_uditch_debts_unit_idx` ON `ops_uditch_debts` (`unit`);
ALTER TABLE `ops_fleet_cash` ADD `kind` text DEFAULT 'setoran' NOT NULL;
ALTER TABLE `ops_fleet_cash` ADD `link_id` text;
