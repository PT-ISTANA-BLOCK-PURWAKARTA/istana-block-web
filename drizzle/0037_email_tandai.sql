-- Email: tandai (bintang) per email (permintaan pemilik 03/12/2026). Rollback: drizzle/down/0037_email_tandai.sql.
ALTER TABLE `mail_messages` ADD `starred` integer DEFAULT 0 NOT NULL;
CREATE INDEX `mail_messages_star_idx` ON `mail_messages` (`mailbox`, `starred`);
