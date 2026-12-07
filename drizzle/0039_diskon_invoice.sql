-- Diskon invoice (keputusan pemilik 07/12/2026): diskon keseluruhan persen / nominal Rp sebelum PPN. Diskon per barang disimpan di JSON items.
-- Rollback: drizzle/down/0039_diskon_invoice.sql.
ALTER TABLE `ops_sales_invoices` ADD `discount_percent` real;--> statement-breakpoint
ALTER TABLE `ops_sales_invoices` ADD `discount_amount` real;
