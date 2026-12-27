-- Pesan internal tim (27/12/2026). Tabel baru saja, tidak mengubah data lama.
-- Diterapkan lewat `wrangler d1 execute` SEBELUM deploy (d1_migrations web tidak lengkap).
CREATE TABLE IF NOT EXISTS `team_rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`pair_key` text,
	`created_by` integer NOT NULL,
	`last_message_id` integer DEFAULT 0 NOT NULL,
	`last_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS `team_rooms_pair_uq` ON `team_rooms` (`pair_key`);
CREATE TABLE IF NOT EXISTS `team_members` (
	`room_id` text NOT NULL,
	`user_id` integer NOT NULL,
	`last_read_id` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`room_id`, `user_id`)
);
CREATE INDEX IF NOT EXISTS `team_members_user_idx` ON `team_members` (`user_id`);
CREATE TABLE IF NOT EXISTS `team_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`room_id` text NOT NULL,
	`user_id` integer NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`files` text DEFAULT '[]' NOT NULL,
	`nonce` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`deleted_at` integer
);
CREATE INDEX IF NOT EXISTS `team_messages_room_idx` ON `team_messages` (`room_id`,`id`);
CREATE UNIQUE INDEX IF NOT EXISTS `team_messages_nonce_uq` ON `team_messages` (`user_id`,`nonce`);
