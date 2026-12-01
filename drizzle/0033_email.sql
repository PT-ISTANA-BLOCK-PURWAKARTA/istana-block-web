-- Email @istanablock.com di aplikasi (permintaan pemilik 01/12/2026; dulu di Domainesia, MX hilang saat domain pindah ke Cloudflare).
-- Email masuk: Cloudflare Email Routing (catch-all) → Worker `email()` → tabel ini + R2 MEDIA (mail/...). Email keluar: binding EMAIL.
-- Kotak surat (alamat) dibuat pemilik; tiap kotak surat diberikan ke akun aplikasi tertentu. Rollback: drizzle/down/0033_email.sql.
CREATE TABLE `mail_boxes` (
  `address` text PRIMARY KEY NOT NULL,
  `name` text DEFAULT '' NOT NULL,
  `signature` text DEFAULT '' NOT NULL,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE TABLE `mail_box_users` (
  `address` text NOT NULL,
  `user_id` integer NOT NULL,
  PRIMARY KEY (`address`, `user_id`)
);
CREATE TABLE `mail_messages` (
  `id` text PRIMARY KEY NOT NULL,
  `mailbox` text NOT NULL,
  `folder` text DEFAULT 'masuk' NOT NULL,
  `message_id` text,
  `in_reply_to` text,
  `refs` text,
  `from_addr` text DEFAULT '' NOT NULL,
  `from_name` text DEFAULT '' NOT NULL,
  `to_addrs` text DEFAULT '' NOT NULL,
  `cc_addrs` text DEFAULT '' NOT NULL,
  `subject` text DEFAULT '' NOT NULL,
  `text_body` text DEFAULT '' NOT NULL,
  `has_html` integer DEFAULT 0 NOT NULL,
  `snippet` text DEFAULT '' NOT NULL,
  `attachments` text DEFAULT '[]' NOT NULL,
  `raw_key` text,
  `size` integer DEFAULT 0 NOT NULL,
  `read_at` integer,
  `sent_by` integer,
  `sent_by_name` text,
  `received_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE INDEX `mail_messages_box_idx` ON `mail_messages` (`mailbox`, `folder`, `received_at`);
CREATE INDEX `mail_messages_msgid_idx` ON `mail_messages` (`message_id`);
INSERT OR IGNORE INTO `mail_boxes` (`address`, `name`) VALUES ('cs@istanablock.com', 'Customer Service Istana Block');
