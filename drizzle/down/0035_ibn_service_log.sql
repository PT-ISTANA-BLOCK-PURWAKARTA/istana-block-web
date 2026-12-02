-- Rollback 0035_ibn_service_log.
ALTER TABLE `ops_ibn_cash` DROP COLUMN `vehicle`;
ALTER TABLE `ops_ibn_cash` DROP COLUMN `service_kind`;
ALTER TABLE `ops_ibn_cash` DROP COLUMN `repairer`;
