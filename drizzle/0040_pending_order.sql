-- Pending Order (keputusan pemilik 09/12/2026): invoice yang sudah DP tapi belum selesai tampil di Pending Order; kantor bisa menandai "Orderan selesai" (invoice lama).
-- Rollback: drizzle/down/0040_pending_order.sql.
ALTER TABLE `ops_sales_invoices` ADD `order_done_at` integer;--> statement-breakpoint
ALTER TABLE `ops_sales_invoices` ADD `order_done_by_name` text;--> statement-breakpoint
ALTER TABLE `ops_sales_invoices` ADD `order_done_note` text;
