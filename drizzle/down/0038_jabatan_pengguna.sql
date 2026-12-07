-- Rollback 0038: hapus kolom jabatan akun.
ALTER TABLE `users` DROP COLUMN `sign_title`;
ALTER TABLE `users` DROP COLUMN `job_title`;
