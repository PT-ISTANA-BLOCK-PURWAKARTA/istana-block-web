-- Log service per mobil IBN (permintaan pemilik 01/12/2026): mobil, jenis biaya (jasa / belanja / campuran), dibayar / TF ke siapa.
-- Rollback: drizzle/down/0035_ibn_service_log.sql.
ALTER TABLE `ops_ibn_cash` ADD `vehicle` text;
ALTER TABLE `ops_ibn_cash` ADD `service_kind` text;
ALTER TABLE `ops_ibn_cash` ADD `repairer` text;
