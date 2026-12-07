-- Jabatan per akun (keputusan pemilik 07/12/2026): job_title = jabatan yang ditampilkan di aplikasi,
-- sign_title = jabatan saat menandatangani dokumen. Kosong = mengikuti peran. Rollback: drizzle/down/0038_jabatan_pengguna.sql.
ALTER TABLE `users` ADD `job_title` text DEFAULT '' NOT NULL;
ALTER TABLE `users` ADD `sign_title` text DEFAULT '' NOT NULL;
