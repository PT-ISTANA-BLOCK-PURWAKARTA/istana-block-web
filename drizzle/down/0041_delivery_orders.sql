DROP INDEX IF EXISTS `ops_deliveries_do_idx`;
ALTER TABLE `ops_deliveries` DROP COLUMN `do_id`;
DROP TABLE IF EXISTS `ops_delivery_orders`;
