-- Penyaring spam / penipuan email (15/12/2026): alasan ditandai spam (null = bersih).
ALTER TABLE `mail_messages` ADD `spam_reason` text;
