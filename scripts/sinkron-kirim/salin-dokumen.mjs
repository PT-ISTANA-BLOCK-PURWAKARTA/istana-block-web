// Salin dokumen app kirim (D1 istana-block-db) → istanablock.com (istana-block-web-db) TANPA dobel — pemilik 20/12/2026
// ("data untuk aplikasi ini dan flow nya copy ke istanablock.com", "make sure tidak double").
//
// Masukan (hasil `wrangler d1 execute --json`):
//   kirim-inv.json  = select * from invoices
//   kirim-docs.json = select * from deliveryNotes; select * from quotations; select * from deliveryOrders
//   web.json        = select id,name from users; select id,number,customer_name,updated_at,termins from ops_sales_invoices;
//                     select number from ops_delivery_notes; select number from ops_quotations; select number from ops_delivery_orders
// Aturan anti-dobel:
//   - Dokumen dicocokkan per NOMOR. Nomor yang sudah ada di web tidak disisipkan lagi; id tetap ("kirim_…") + INSERT OR IGNORE
//     sehingga menjalankan ulang tidak membuat baris kedua.
//   - Invoice salinan lama (id "kirim_<id>") diperbarui dari app kirim bila app kirim lebih baru (pembayaran, baris, status).
//     Invoice yang dibuat/diubah langsung di web (id bukan "kirim_") TIDAK disentuh.
//   - Nomor sama tetapi pelanggan beda = bentrok: tidak disalin, dilaporkan.
//   - Surat jalan: order_id / driver_id / vehicle_id dikosongkan (id app kirim tidak berlaku di web); nomor PO, nama sopir & plat tetap.
// Pemakaian: node scripts/sinkron-kirim/salin-dokumen.mjs kirim-inv.json kirim-docs.json web.json out.sql
import { readFileSync, writeFileSync } from "node:fs";

const [invPath, docsPath, webPath, outPath] = process.argv.slice(2);
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const [kInv] = read(invPath);
const [kNotes, kQuotes, kDos] = read(docsPath);
const [wUsers, wInv, wNotes, wQuotes, wDos] = read(webPath);

const q = (v) => (v == null ? "NULL" : typeof v === "number" ? String(v) : typeof v === "boolean" ? (v ? "1" : "0") : `'${String(v).replace(/'/g, "''")}'`);
const sec = (ms) => (ms == null ? null : Math.floor(Number(ms) / 1000));
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const users = new Map(wUsers.results.map((u) => [String(u.name).trim().toLowerCase(), u.id]));
const userId = (name) => (name ? users.get(String(name).trim().toLowerCase()) ?? null : null);
const by = (name) => (name ? `${name} (app kirim)` : "app kirim");

const out = [];
const report = { invoiceBaru: 0, invoiceDiperbarui: 0, invoiceWebDibiarkan: 0, sjBaru: 0, penawaranBaru: 0, doBaru: 0, bentrok: [] };

// ---------- Invoice ----------
const webInv = new Map(wInv.results.map((r) => [r.number, r]));
const invCols = "id, seq, number, invoice_date, quotation_id, order_id, order_po_number, customer_name, customer_address, customer_phone, po_number, items, shipments, ppn_percent, down_payment_percent, down_payment_amount, discount_percent, discount_amount, note, bank_name, bank_account, signer_id, signer_name, status, paid_amount, paid_at, payment_method, payment_note, paid_by_name, payments, issuer, driver_name, plate, route, ship_date, created_by, created_by_name, created_at, updated_at, order_done_at, order_done_by_name, order_done_note, termins";
const invValues = (r) => [
  `kirim_${r.id}`, r.seq, r.number, sec(r.invoiceDate), null, null, r.orderPoNumber, r.customerName, r.customerAddress, r.customerPhone, r.poNumber, r.items ?? "[]", "[]",
  r.ppnPercent ?? 0, r.downPaymentPercent, r.downPaymentAmount, r.discountPercent, r.discountAmount, r.note, r.bankName, r.bankAccount, userId(r.signerName), r.signerName, r.status, r.paidAmount, sec(r.paidAt), r.paymentMethod, r.paymentNote, r.paidByName, r.payments,
  r.issuer, r.driverName, r.plateNumber, r.route, r.shipDate, null, by(r.createdByName), sec(r.createdAt), sec(r.updatedAt), sec(r.orderDoneAt), r.orderDoneByName, r.orderDoneNote, r.termins ?? "[]",
];
for (const r of kInv.results) {
  const w = webInv.get(r.number);
  if (!w) {
    out.push(`INSERT OR IGNORE INTO ops_sales_invoices (${invCols}) VALUES (${invValues(r).map(q).join(", ")});`);
    report.invoiceBaru++;
    continue;
  }
  if (norm(w.customer_name) !== norm(r.customerName)) { report.bentrok.push(`invoice ${r.number}: web "${w.customer_name}" ≠ kirim "${r.customerName}"`); continue; }
  if (!String(w.id).startsWith("kirim_")) { report.invoiceWebDibiarkan++; continue; }
  // Salinan sudah terbaru (termin di app kirim disimpan tanpa mengubah updatedAt, jadi dibandingkan juga).
  if (Number(w.updated_at) >= sec(r.updatedAt) && (w.termins ?? "[]") === (r.termins ?? "[]")) continue;
  const v = invValues(r);
  const cols = invCols.split(", ");
  const keep = new Set(["id", "number", "quotation_id", "order_id", "shipments", "created_by", "created_at"]);
  const sets = cols.map((c, i) => (keep.has(c) ? null : `${c} = ${q(v[i])}`)).filter(Boolean).join(", ");
  out.push(`UPDATE ops_sales_invoices SET ${sets} WHERE id = ${q(w.id)} AND number = ${q(r.number)};`);
  report.invoiceDiperbarui++;
}

// ---------- Surat jalan ----------
const webNotes = new Set(wNotes.results.map((r) => r.number));
for (const r of kNotes.results) {
  if (webNotes.has(r.number)) continue;
  const v = [`kirim_sj_${r.id}`, r.issuer, r.seq, r.number, r.noteDate, r.poNumber, r.terms, r.customerName, r.customerPhone, r.address, r.note, r.items ?? "[]", r.driverName, r.plateNumber, null, null, null, r.orderPoNumber, r.isInternal ? 1 : 0, r.pickup ? 1 : 0, userId(r.signerName), r.signerName, null, by(r.createdByName), sec(r.createdAt), sec(r.updatedAt)];
  out.push(`INSERT OR IGNORE INTO ops_delivery_notes (id, issuer, seq, number, note_date, po_number, terms, customer_name, customer_phone, address, note, items, driver_name, plate, driver_id, vehicle_id, order_id, order_po_number, is_internal, pickup, signer_id, signer_name, created_by, created_by_name, created_at, updated_at) VALUES (${v.map(q).join(", ")});`);
  report.sjBaru++;
}

// ---------- Penawaran ----------
const webQuotes = new Set(wQuotes.results.map((r) => r.number));
for (const r of kQuotes.results) {
  if (webQuotes.has(r.number)) continue;
  const v = [`kirim_q_${r.id}`, r.seq, r.number, sec(r.quoteDate), r.projectName, r.projectCity, r.customerName, r.customerAddress, r.customerPhone, r.work, r.location, r.items ?? "[]", r.terms ?? "[]", r.bankName, r.bankAccount, userId(r.signerName), r.signerName, r.signerTitle, r.customerSignTitle, r.status, null, by(r.createdByName), sec(r.createdAt), sec(r.updatedAt), r.attnName, r.attnPhone];
  out.push(`INSERT OR IGNORE INTO ops_quotations (id, seq, number, quote_date, project_name, project_city, customer_name, customer_address, customer_phone, work, location, items, terms, bank_name, bank_account, signer_id, signer_name, signer_title, customer_sign_title, status, created_by, created_by_name, created_at, updated_at, attn_name, attn_phone) VALUES (${v.map(q).join(", ")});`);
  report.penawaranBaru++;
}

// ---------- DO toko / material ----------
const webDos = new Set(wDos.results.map((r) => r.number));
for (const r of kDos.results) {
  if (webDos.has(r.number)) continue;
  const v = [`kirim_do_${r.id}`, r.number, r.doDate, r.customerName, r.customerPhone, r.address, r.terms, r.items ?? "[]", r.note, r.status, null, by(r.createdByName), sec(r.createdAt), sec(r.updatedAt)];
  out.push(`INSERT OR IGNORE INTO ops_delivery_orders (id, number, do_date, customer_name, customer_phone, address, terms, items, note, status, created_by, created_by_name, created_at, updated_at) VALUES (${v.map(q).join(", ")});`);
  report.doBaru++;
}

writeFileSync(outPath, out.join("\n") + "\n");
console.error(JSON.stringify(report, null, 2));
