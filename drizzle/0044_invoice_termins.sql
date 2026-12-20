-- Pengajuan pembayaran termin per invoice (20/12/2026, sama dengan app kirim 0148): JSON [{ no, percent, amount, requestedAt, label, note, byName }].
-- Termin 1 = uang muka invoice kecuali diganti. Diterapkan lewat `wrangler d1 execute` (d1_migrations web tidak lengkap).
ALTER TABLE `ops_sales_invoices` ADD `termins` text DEFAULT '[]' NOT NULL;
