// Migrasi Data Zahir per 30/11/2026 (file "Migrasi_Data_Istana_Block_Purwakarta_30Nov2026.xlsx", dikirim pemilik 01/12/2026).
// Pemilik memilih: akun & pelanggan + piutang & histori invoice (harta tetap & bahan baku TIDAK). Hanya yang belum ada di web.
// Masukan: data/migrasi-30nov/migrasi.json (sheet → baris) + ekspor web (akun.json, kontak.json, piutang.json, jual.json).
// Keluaran: data/migrasi-30nov/migrasi-30nov.sql (idempoten: INSERT OR IGNORE / UPDATE bersyarat) dan ringkasan di layar.
// - Akun Zahir yang belum ada → fin_accounts (id acc_<kode>, kelompok mengikuti akun berawalan sama).
// - Pelanggan Zahir: kode sudah ada → dilewati; nama sama (pelanggan tanpa kode) → diberi kode & telepon; lainnya → kontak baru.
// - Piutang terbuka yang belum ada → batch saldo awal baru per 30/11 (sama seperti menu Impor Saldo Awal Piutang, bisa dibatalkan).
// - Invoice penjualan Zahir yang belum ada di histori → zh_docs/zh_doc_lines (hanya baca, tanpa jurnal).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const D = join(dirname(fileURLToPath(import.meta.url)), "data", "migrasi-30nov");
const X = JSON.parse(readFileSync(join(D, "migrasi.json"), "utf8"));
const W = (n) => JSON.parse(readFileSync(join(D, `${n}.json`), "utf8"))[0].results;
const rows = (sheet) => { const [h, ...r] = X[sheet]; return r.filter((x) => x.some((v) => v !== "")).map((x) => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };
const q = (v) => (v == null || v === "" ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
const s = (v) => `'${String(v ?? "").replace(/'/g, "''")}'`;
const num = (v) => (v === "" || v == null ? 0 : Number(v));
const xd = (d) => (typeof d === "number" ? new Date(Date.UTC(1899, 11, 30) + d * 864e5).toISOString().slice(0, 10) : String(d));
const norm = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, "");
const now = Math.floor(Date.now() / 1000);
const sql = ["-- Migrasi Data Zahir per 30/11/2026: akun, pelanggan, piutang terbuka, histori invoice penjualan (dibuat scripts/impor-zahir/migrasi-30nov.mjs)."];
const sum = {};

// 1. Akun
const webAcc = W("akun");
const accBy = new Map(webAcc.map((a) => [a.code, a]));
const grpByPrefix = new Map();
for (const a of webAcc) if (/^\d{3}-/.test(a.code) && !grpByPrefix.has(a.code.slice(0, 3))) grpByPrefix.set(a.code.slice(0, 3), a.grp);
const grpOf = (code, tipe, sub) => {
  const p = code.slice(0, 3);
  if (grpByPrefix.has(p)) return grpByPrefix.get(p);
  if (/Kas/.test(sub)) return "kas_bank";
  if (p.startsWith("13")) return "piutang";
  if (p.startsWith("15") || p.startsWith("16")) return "aset_lancar_lain";
  if (p.startsWith("171")) return "akum_penyusutan";
  if (p.startsWith("17") || p.startsWith("18")) return "aset_tetap";
  if (tipe === "Kewajiban") return "hutang_lain";
  if (tipe === "Ekuitas") return "modal";
  if (tipe === "Pendapatan") return p.startsWith("4") ? "pendapatan" : "pendapatan";
  if (p.startsWith("5")) return "hpp";
  if (p.startsWith("8") || p.startsWith("9")) return "beban_lain";
  return "beban";
};
let acc = 0;
for (const a of rows("Akun & Saldo")) {
  const code = String(a["Kode Akun"]);
  if (!/^\d{3}-\d{2}$/.test(code) || accBy.has(code)) continue;
  const name = String(a["Nama Akun"] || "").trim() || `Akun ${code} (tanpa nama di Zahir)`;
  sql.push(`INSERT OR IGNORE INTO fin_accounts (id, code, name, grp, active, note) VALUES (${s("acc_" + code)}, ${s(code)}, ${s(name)}, ${s(grpOf(code, a["Tipe"], String(a["Sub-Tipe"])))}, 1, ${s("Dari Zahir (Migrasi Data 30/11/2026)")});`);
  acc++;
}
sum.akunBaru = acc;

// 2. Pelanggan
const contacts = W("kontak");
const byCode = new Map(contacts.filter((c) => c.code).map((c) => [c.code, c]));
const freeByName = new Map();
for (const c of contacts) if (!c.code && (c.kind === "pelanggan" || c.kind === "keduanya") && !freeByName.has(norm(c.name))) freeByName.set(norm(c.name), c);
const custId = new Map(); // kode Zahir → id kontak web
let dikodekan = 0, baru = 0;
for (const p of rows("Pelanggan")) {
  const code = String(p["Kode Pelanggan"]).trim();
  const name = String(p["Nama / Perusahaan"]).trim();
  if (!code || !name) continue;
  if (byCode.has(code)) { custId.set(code, byCode.get(code).id); continue; }
  const phone = String(p["Telepon"] || "").trim();
  const person = String(p["Kontak"] || "").trim();
  const ex = freeByName.get(norm(name));
  if (ex) {
    freeByName.delete(norm(name));
    sql.push(`UPDATE fin_contacts SET code = ${s(code)}, phone = coalesce(nullif(phone, ''), ${s(phone)}), updated_at = ${now} WHERE id = ${s(ex.id)} AND coalesce(code, '') = '';`);
    custId.set(code, ex.id); dikodekan++;
  } else {
    const id = `zcust_${code.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
    sql.push(`INSERT OR IGNORE INTO fin_contacts (id, kind, name, company, phone, email, address, npwp, term_days, note, active, code) VALUES (${s(id)}, 'pelanggan', ${s(name)}, '', ${q(phone) === "NULL" ? "''" : q(phone)}, '', '', '', 0, ${s(["Zahir " + code, person && `kontak ${person}`].filter(Boolean).join(" · "))}, 1, ${s(code)});`);
    custId.set(code, id); baru++;
  }
}
sum.pelangganDiberiKode = dikodekan; sum.pelangganBaru = baru;

// 3. Piutang terbuka yang belum ada (batch saldo awal baru, bisa dibatalkan dari menu Impor Saldo Awal Piutang)
const webPiu = W("piutang");
const has = (no) => webPiu.some((w) => [w.number, w.ext_ref].some((v) => v && String(v).endsWith(no)));
const missing = rows("Piutang Terbuka").filter((p) => p["No. Faktur"] !== "" && !has(String(p["No. Faktur"])));
if (missing.length) {
  const batch = "zahir-piutang-20261130";
  const total = Math.round(missing.reduce((t, p) => t + num(p["Sisa Piutang"]), 0));
  sql.push(`INSERT OR IGNORE INTO fin_opening_batches (id, kind, as_of, file_name, row_count, total, gl_balance, difference, reason, created_by, created_by_name, created_at, updated_at) VALUES (${s(batch)}, 'piutang', '2026-11-30', ${s("Migrasi_Data_Istana_Block_Purwakarta_30Nov2026.xlsx")}, ${missing.length}, ${total}, 0, 0, ${s("Tambahan per 30/11/2026: faktur piutang Zahir yang belum ada di impor 28/11 (diminta pemilik 01/12/2026).")}, NULL, 'Impor Zahir 30/11', ${now}, ${now});`);
  for (const p of missing) {
    const no = String(p["No. Faktur"]);
    const contact = custId.get(String(p["Kode Pelanggan"]));
    if (!contact) throw new Error(`Pelanggan ${p["Kode Pelanggan"]} tidak ditemukan untuk faktur ${no}`);
    const date = xd(p["Tgl Faktur"]), due = xd(p["Jatuh Tempo"]);
    sql.push(`INSERT OR IGNORE INTO fin_invoices (id, number, date, due_date, contact_id, order_id, subtotal, discount, ongkir, taxable, tax_rate, tax, total, paid, note, void, created_by, created_at, updated_at, opening_batch_id, ext_ref) SELECT ${s("zpiu_" + no)}, CASE WHEN EXISTS (SELECT 1 FROM fin_invoices WHERE number = ${s(no)}) THEN ${s(no + "-SA")} ELSE ${s(no)} END, ${s(date)}, ${s(due < date ? date : due)}, ${s(contact)}, NULL, 0, 0, 0, 0, 0, 0, ${Math.round(num(p["Sisa Piutang"]))}, 0, ${s("Saldo awal Zahir per 2026-11-30 (Migrasi Data 30/11)")}, 0, NULL, ${now}, ${now}, ${s(batch)}, ${s(no)};`);
  }
  sum.piutangBaru = `${missing.length} faktur Rp${total.toLocaleString("id-ID")}`;
}

// 4. Histori invoice penjualan (hanya baca)
const jual = new Set(W("jual").map((j) => String(j.ref)));
const lines = rows("Invoice Rincian");
let hist = 0, histLines = 0;
for (const i of rows("Invoice Penjualan")) {
  const ref = String(i["No. Faktur"]).trim();
  if (!ref || jual.has(ref)) continue;
  const id = `zh:penjualan:${ref}`;
  const name = String(i["Nama Pelanggan"] || "").trim();
  const status = String(i["Status"] || "");
  const sisa = num(i["Sisa"]);
  const note = [`Penjualan, ${name}`, status && (sisa > 0.5 ? `${status} · sisa Rp${Math.round(sisa).toLocaleString("id-ID")}` : status), i["Jenis"] && String(i["Jenis"]).startsWith("Saldo awal") ? "saldo awal tanpa rincian barang" : ""].filter(Boolean).join(" · ");
  sql.push(`INSERT OR IGNORE INTO zh_docs (id, kind, ref, date, party_code, party_name, note, order_ref, subtotal, journal_number, created_at) VALUES (${s(id)}, 'penjualan', ${s(ref)}, ${s(xd(i["Tanggal"]))}, ${s(i["Kode Pelanggan"])}, ${s(name)}, ${s(note)}, '', ${num(i["Total Faktur"]) || num(i["Sub Total"])}, ${s(/^\d{8}$/.test(ref) ? `SJ/${ref}` : "")}, ${now});`);
  hist++;
  lines.filter((l) => String(l["No. Faktur"]) === ref).forEach((l, n) => {
    sql.push(`INSERT OR IGNORE INTO zh_doc_lines (id, doc_id, sort, label, qty, unit, price, amount) VALUES (${s(`${id}:${n}`)}, ${s(id)}, ${n}, ${s(l["Nama Barang"] || l["Kode Barang"])}, ${num(l["Qty"])}, ${s(l["Satuan"])}, ${num(l["Harga Satuan"])}, ${num(l["Sub Total"])});`);
    histLines++;
  });
}
sum.historiInvoice = hist; sum.historiBaris = histLines;
writeFileSync(join(D, "migrasi-30nov.sql"), sql.join("\n") + "\n");
console.log(sum, "baris SQL", sql.length);
