-- Rollback 0029_uditch_ibn: hapus tabel hutang U-Ditch & bahan baku IBN, kolom unit slip gaji.
-- Baris Operational U-Ditch otomatis (source_key 'hutang:%', 'bahan:%', 'gaji:%') ikut dihapus agar saldo Lina kembali.
DELETE FROM `ops_uditch_entries` WHERE `source_key` LIKE 'hutang:%' OR `source_key` LIKE 'bahan:%' OR `source_key` LIKE 'gaji:%';
DROP TABLE IF EXISTS `ops_uditch_debt_payments`;
DROP TABLE IF EXISTS `ops_uditch_debts`;
DROP TABLE IF EXISTS `ops_ibn_materials`;
ALTER TABLE `ops_payslips` DROP COLUMN `unit`;
