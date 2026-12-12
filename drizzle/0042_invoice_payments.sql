-- Riwayat pembayaran invoice (permintaan pemilik 12/12/2026): DP bisa lebih dari 2 kali; faktur menampilkan tiap pembayaran & sisa.
-- Rollback: drizzle/down/0042_invoice_payments.sql.
ALTER TABLE `ops_sales_invoices` ADD `payments` text;
