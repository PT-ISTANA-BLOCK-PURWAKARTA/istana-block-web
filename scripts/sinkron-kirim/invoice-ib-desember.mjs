// Salin invoice IN-IB dari app.kirimistanablock.com (D1 istana-block-db, tabel invoices) ke istanablock.com
// (ops_sales_invoices) — keputusan pemilik 14/12/2026: invoice mulai 1/12/2026 dibukukan di web.
// Masukan: <kirim.json> = hasil `select * from invoices where issuer='ib' and invoiceDate >= <ms 1/12 WIB>`;
//          <web.json>   = `select number from ops_sales_invoices where issuer='ib'; select id, name from users`.
// Keluaran SQL (INSERT OR IGNORE, id "kirim_<id>"): nomor yang sudah ada di web dilewati. Pengiriman (shipments) & pesanan
// tidak ikut (id app kirim tidak berlaku di web). Setelah diterapkan, jalankan "Bukukan ulang" di Keuangan → Invoice.
// Pemakaian: node scripts/sinkron-kirim/invoice-ib-desember.mjs kirim.json web.json > out.sql
import { readFileSync } from "node:fs";
const [kirim, web] = process.argv.slice(2).map((p) => JSON.parse(readFileSync(p, "utf8")));
const rows = kirim[0].results;
const have = new Set(web[0].results.map((r) => r.number));
const users = new Map(web[1].results.map((u) => [String(u.name).trim().toLowerCase(), u.id]));
const q = (v) => (v == null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const sec = (ms) => (ms == null ? null : Math.floor(Number(ms) / 1000));
const out = [];
let n = 0;
for (const r of rows) {
  if (have.has(r.number)) continue;
  const signer = r.signerName ? users.get(String(r.signerName).trim().toLowerCase()) ?? null : null;
  out.push(`INSERT OR IGNORE INTO ops_sales_invoices (id, seq, number, invoice_date, quotation_id, order_id, order_po_number, customer_name, customer_address, customer_phone, po_number, items, shipments, ppn_percent, down_payment_percent, down_payment_amount, discount_percent, discount_amount, note, bank_name, bank_account, signer_id, signer_name, status, paid_amount, paid_at, payment_method, payment_note, paid_by_name, payments, issuer, driver_name, plate, route, ship_date, created_by, created_by_name, created_at, updated_at, order_done_at, order_done_by_name, order_done_note) VALUES (${[
    q(`kirim_${r.id}`), q(r.seq), q(r.number), q(sec(r.invoiceDate)), "NULL", "NULL", q(r.orderPoNumber), q(r.customerName), q(r.customerAddress), q(r.customerPhone), q(r.poNumber), q(r.items ?? "[]"), q("[]"),
    q(r.ppnPercent ?? 0), q(r.downPaymentPercent), q(r.downPaymentAmount), q(r.discountPercent), q(r.discountAmount), q(r.note), q(r.bankName), q(r.bankAccount), q(signer), q(r.signerName), q(r.status), q(r.paidAmount), q(sec(r.paidAt)), q(r.paymentMethod), q(r.paymentNote), q(r.paidByName), q(r.payments),
    q(r.issuer), q(r.driverName), q(r.plateNumber), q(r.route), q(r.shipDate), "NULL", q(r.createdByName ? `${r.createdByName} (app kirim)` : "app kirim"), q(sec(r.createdAt)), q(sec(r.updatedAt)), q(sec(r.orderDoneAt)), q(r.orderDoneByName), q(r.orderDoneNote),
  ].join(", ")});`);
  n++;
}
process.stdout.write(out.join("\n") + "\n");
console.error(`${n} invoice baru dari ${rows.length} (dilewati karena nomor sudah ada: ${rows.length - n})`);
