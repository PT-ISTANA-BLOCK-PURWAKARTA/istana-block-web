import "server-only";
import { sql } from "drizzle-orm";
import { getEnv } from "@/db";
import { firstFreeNumber, invoiceNumber, issuerOf, LAST_MANUAL_INVOICE_SEQ } from "@/lib/erp/salesInvoice";
import { UserError, type DB } from "@/lib/erp/server";

const UNREADABLE = "Nomor terakhir di app kirim tidak terbaca, jadi nomor otomatis bisa bentrok. Coba simpan lagi sebentar lagi.";

/** Baca database app kirim (hanya baca). Tanpa binding (demo) = tidak ada aplikasi lain. */
async function kirimRows<T>(query: string, ...args: unknown[]): Promise<T[]> {
  const k = (await getEnv()).KIRIM;
  if (!k) return [];
  try { return (await k.prepare(query).bind(...args).all<T>()).results; } catch (e) {
    // Di komputer pengembangan database app kirim biasanya kosong.
    if (process.env.NODE_ENV === "development" && /no such table/.test(String(e))) return [];
    console.error("Nomor app kirim tidak terbaca:", e); throw new UserError(UNREADABLE); }
}

/** Nomor invoice berikutnya: setelah nomor tertinggi di web DAN app kirim (28/12/2026), melewati nomor yang sudah diketik manual. */
export async function nextInvoiceNumber(db: DB, issuer: string): Promise<{ seq: number; number: string }> {
  const like = `${issuerOf(issuer).prefix}%`;
  const [web, kirim] = await Promise.all([
    db.all<{ seq: number; number: string }>(sql`select seq, number from ops_sales_invoices where number like ${like}`),
    kirimRows<{ seq: number; number: string }>("select seq, number from invoices where number like ?", like),
  ]);
  return firstFreeNumber([...web, ...kirim], issuer === "ib" ? LAST_MANUAL_INVOICE_SEQ : 0, (seq) => invoiceNumber(seq, issuer));
}

/** Untuk petunjuk "Otomatis: …" di formulir: tidak menggagalkan halaman bila app kirim tidak terbaca. */
export const nextInvoiceHint = (db: DB, issuer: string) => nextInvoiceNumber(db, issuer).then((n) => n.number, () => "ditentukan saat disimpan");

/** Nomor yang diketik sendiri juga tidak boleh sama dengan invoice lain di app kirim. */
export async function assertNumberFree(db: DB, number: string, id: string) {
  const mine = id ? await db.get<{ number: string }>(sql`select number from ops_sales_invoices where id = ${id}`) : undefined;
  if (mine?.number === number) return;
  const web = await db.get<{ id: string }>(sql`select id from ops_sales_invoices where number = ${number} and id <> ${id} limit 1`);
  if (web) throw new UserError(`Nomor ${number} sudah dipakai invoice lain.`);
  const [kirim] = await kirimRows<{ id: number; customerName: string }>("select id, customerName from invoices where number = ? limit 1", number);
  if (kirim && id !== `kirim_${kirim.id}`) throw new UserError(`Nomor ${number} sudah dipakai di app kirim (${kirim.customerName}).`);
}
