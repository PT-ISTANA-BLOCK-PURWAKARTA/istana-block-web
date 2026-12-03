-- Rollback 0037_email_tandai.
DROP INDEX IF EXISTS `mail_messages_star_idx`;
ALTER TABLE `mail_messages` DROP COLUMN `starred`;
