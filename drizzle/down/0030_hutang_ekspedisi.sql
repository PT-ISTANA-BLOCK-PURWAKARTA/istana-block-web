-- Rollback 0030_hutang_ekspedisi: hapus hutang Ekspedisi & pembayarannya, pinjaman IB otomatis dari Dana Cepi, lalu kolom barunya.
DELETE FROM `ops_uditch_debt_payments` WHERE `debt_id` IN (SELECT `id` FROM `ops_uditch_debts` WHERE `unit` = 'ekspedisi');
DELETE FROM `ops_uditch_debts` WHERE `unit` = 'ekspedisi';
DELETE FROM `ops_cepi_loans` WHERE `id` IN (SELECT `link_id` FROM `ops_fleet_cash` WHERE `kind` = 'pinjaman_ib' AND `link_id` IS NOT NULL);
DROP INDEX IF EXISTS `ops_uditch_debts_unit_idx`;
ALTER TABLE `ops_uditch_debts` DROP COLUMN `unit`;
ALTER TABLE `ops_fleet_cash` DROP COLUMN `link_id`;
ALTER TABLE `ops_fleet_cash` DROP COLUMN `kind`;
