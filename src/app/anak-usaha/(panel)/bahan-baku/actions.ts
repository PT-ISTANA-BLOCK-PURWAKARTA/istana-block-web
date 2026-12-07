"use server";

// Bahan Baku IBN: catat pembelian (masuk stok IB / langsung ke tamu) dan bahan keluar (surat jalan / dipakai produksi).
// Lihat src/lib/ops/ibnMaterials.ts untuk aturannya.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb } from "@/db";
import { requireAnakWrite } from "@/lib/auth";
import { guard, UserError } from "@/lib/erp/server";
import { isDate, parseRupiah } from "@/lib/erp/util";
import { IBN_PRODUCTS, materialCategory, materialKey, type IbnKind } from "@/lib/ops/ibnMaterials";
import { CATEGORY_BY_CODE, type UditchCategoryCode } from "@/lib/ops/uditch";
import { isLinaAccount, setLinkedEntry } from "@/lib/ops/uditchLinks";
import { IBN_MATERIAL_AKUN } from "@/lib/ops/ibnCash";
import { can } from "@/lib/roles";

const PATH = "/anak-usaha/bahan-baku";
async function editor() {
  const user = await requireAnakWrite("uditch", "keuangan");
  if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) throw new UserError("Hanya PIC U-Ditch (Lina) atau Keuangan yang boleh mencatat bahan baku IBN.");
  return user;
}
const num = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim(); if (!s) return null; const n = Number(s.replace(/\./g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
type Db = Awaited<ReturnType<typeof getDb>>;
type Row = { id: string; move_date: string; direction: string; kind: IbnKind; material: string; quantity: number; unit: string; total: number; supplier: string | null; for_product: string | null; customer_name: string | null; pay_account: string | null; category: string | null; note: string; receipt_id: string | null };

/** Stok bahan IBN di IB per bahan+satuan (masuk stok − keluar), tanpa baris `exceptId`. */
async function stockOf(db: Db, material: string, unit: string, exceptId: string) {
  const rows = await db.all<{ material: string; unit: string; direction: string; kind: string; quantity: number }>(sql`select material, unit, direction, kind, quantity from ops_ibn_materials where id <> ${exceptId}`);
  const key = materialKey(material, unit);
  return rows.filter((r) => materialKey(r.material, r.unit) === key).reduce((s, r) => s + (r.kind === "stok" ? r.quantity : r.direction === "keluar" ? -r.quantity : 0), 0);
}

/** Efek pembelian: Barang masuk IB (stok), baris kas Lina (bayar langsung) atau hutang (tempo). */
async function syncPurchase(db: Db, r: Row, dueDate: string | null, user: { id: number; name: string }) {
  const label = `${r.material} ${r.quantity.toLocaleString("id-ID")} ${r.unit}`;
  const what = [`Bahan baku IBN: ${label}`, r.for_product ? `untuk ${r.for_product}` : null, r.kind === "langsung" && r.customer_name ? `langsung ke ${r.customer_name}` : null].filter(Boolean).join(" · ");
  // 1. Barang masuk IB (hanya yang masuk stok IB).
  if (r.direction === "masuk" && r.kind === "stok") {
    const at = Math.floor(new Date(`${r.move_date}T12:00:00+07:00`).getTime() / 1000);
    const notes = `Dibeli IBN (Lina)${r.for_product ? ` untuk ${r.for_product}` : ""} · dicatat dari Bahan Baku IBN${r.note ? ` · ${r.note}` : ""}`;
    if (r.receipt_id) await db.run(sql`update ops_goods_receipts set received_at = ${at}, item_name = ${r.material}, supplier = ${r.supplier}, quantity = ${r.quantity}, unit = ${r.unit}, notes = ${notes}, updated_at = unixepoch() where id = ${r.receipt_id}`);
    else {
      const rid = crypto.randomUUID();
      await db.run(sql`insert into ops_goods_receipts (id, received_at, category, item_name, supplier, quantity, unit, status, photo_keys, notes, created_by) values (${rid}, ${at}, 'bahan_baku', ${r.material}, ${r.supplier}, ${r.quantity}, ${r.unit}, 'diterima', '[]', ${notes}, ${user.id})`);
      await db.run(sql`update ops_ibn_materials set receipt_id = ${rid} where id = ${r.id}`);
    }
  } else if (r.receipt_id) {
    await db.run(sql`delete from ops_goods_receipts where id = ${r.receipt_id}`);
    await db.run(sql`update ops_ibn_materials set receipt_id = null where id = ${r.id}`);
  }
  // 2. Pembayaran: langsung dari saldo Lina, atau hutang tempo.
  const key = `bahan:${r.id}`;
  const isBuy = r.direction === "masuk";
  const paidNow = isBuy && r.pay_account && isLinaAccount(r.pay_account);
  // Kas IBN (sejak IBN dipisah dari U-Ditch 01/12/2026): baris Kas Keluar di Buku Kas IBN, akun 5-101.
  const fromIbn = isBuy && r.pay_account === "kas_ibn";
  const ibnRow = await db.get<{ id: string }>(sql`select id from ops_ibn_cash where source_key = ${key}`);
  if (fromIbn) {
    if (ibnRow) await db.run(sql`update ops_ibn_cash set entry_date = ${r.move_date}, item = ${what}, party = ${r.supplier}, total = ${r.total}, akun = ${IBN_MATERIAL_AKUN}, updated_by_name = ${user.name}, updated_at = unixepoch() where id = ${ibnRow.id}`);
    else await db.run(sql`insert into ops_ibn_cash (id, entry_date, account, direction, akun, item, party, pic, total, note, source_key, sort, created_by, created_by_name) values (${crypto.randomUUID()}, ${r.move_date}, 'kas_ibn', 'keluar', ${IBN_MATERIAL_AKUN}, ${what}, ${r.supplier}, 'Lina', ${r.total}, 'Otomatis dari Bahan Baku IBN', ${key}, 9999, ${user.id}, ${user.name})`);
  } else if (ibnRow) await db.run(sql`delete from ops_ibn_cash where id = ${ibnRow.id}`);
  await setLinkedEntry(db, key, paidNow ? { entryDate: r.move_date, account: r.pay_account!, direction: "keluar", item: what, total: r.total, category: r.category, party: r.supplier, qty: r.quantity, price: r.quantity ? Math.round(r.total / r.quantity) : null, note: "Otomatis dari Bahan Baku IBN" } : null, user.name);
  const debt = await db.get<{ id: string; paid: number }>(sql`select d.id, coalesce((select sum(amount) from ops_uditch_debt_payments p where p.debt_id = d.id), 0) paid from ops_uditch_debts d where d.source_key = ${key}`);
  if (isBuy && r.pay_account === "tempo") {
    if (debt && debt.paid > r.total + 0.5) throw new UserError("Total pembelian lebih kecil dari hutang yang sudah dibayar.");
    if (debt) await db.run(sql`update ops_uditch_debts set debt_date = ${r.move_date}, supplier = ${r.supplier ?? "Pemasok"}, description = ${what}, amount = ${r.total}, due_date = ${dueDate}, category = ${r.category}, updated_by_name = ${user.name}, updated_at = unixepoch() where id = ${debt.id}`);
    else await db.run(sql`insert into ops_uditch_debts (id, debt_date, supplier, description, amount, due_date, category, note, source_key, created_by, created_by_name, updated_by_name) values (${crypto.randomUUID()}, ${r.move_date}, ${r.supplier ?? "Pemasok"}, ${what}, ${r.total}, ${dueDate}, ${r.category}, '', ${key}, ${user.id}, ${user.name}, ${user.name})`);
  } else if (debt) {
    if (debt.paid > 0.5) throw new UserError("Hutang pembelian ini sudah ada pembayarannya — hapus pembayarannya dulu di Hutang Piutang U-Ditch.");
    await db.run(sql`delete from ops_uditch_debts where id = ${debt.id}`);
  }
}

export async function saveIbnMaterial(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const user = await editor();
    const db = await getDb();
    const id = String(form.get("id") ?? "");
    const prev = id ? await db.get<Row>(sql`select * from ops_ibn_materials where id = ${id}`) : undefined;
    if (id && !prev) throw new UserError("Catatan bahan baku tidak ditemukan.");
    const kind = String(form.get("kind") ?? "") as IbnKind;
    if (!["stok", "langsung", "sj", "pakai"].includes(kind)) throw new UserError("Pilih jenis catatan.");
    const direction = kind === "stok" || kind === "langsung" ? "masuk" : "keluar";
    const moveDate = String(form.get("moveDate") ?? "");
    if (!isDate(moveDate)) throw new UserError("Isi tanggal.");
    const material = String(form.get("material") ?? "").trim().slice(0, 120);
    if (material.length < 2) throw new UserError("Isi nama bahan baku.");
    const unit = String(form.get("unit") ?? "").trim().slice(0, 20) || "m³";
    const quantity = num(form.get("quantity"));
    if (!(quantity && quantity > 0)) throw new UserError("Isi jumlah.");
    const forProduct = String(form.get("forProduct") ?? "").trim();
    if (!(IBN_PRODUCTS as readonly string[]).includes(forProduct)) throw new UserError("Pilih untuk produk apa (paving, genteng, U-Ditch, dll.).");
    const note = String(form.get("note") ?? "").trim().slice(0, 500);
    let supplier: string | null = null, customer: string | null = null, sj: string | null = null, payAccount: string | null = null, category: string | null = null, total = 0, price = 0, dueDate: string | null = null;
    if (direction === "masuk") {
      supplier = String(form.get("supplier") ?? "").trim().slice(0, 160) || null;
      if (!supplier) throw new UserError("Isi nama pemasok.");
      price = num(form.get("price")) ?? 0;
      total = Math.round(parseRupiah(form.get("total")) || quantity * price);
      if (!(total > 0)) throw new UserError("Isi harga atau total pembelian.");
      payAccount = String(form.get("payAccount") ?? "");
      if (!isLinaAccount(payAccount) && payAccount !== "tempo" && payAccount !== "kas_ibn") throw new UserError("Pilih pembayaran: Kas IBN, TF Lina, Cash Lina, atau tempo (hutang).");
      const due = String(form.get("dueDate") ?? "");
      dueDate = payAccount === "tempo" && isDate(due) ? due : null;
      const c = String(form.get("category") ?? "");
      category = c && CATEGORY_BY_CODE[c as UditchCategoryCode] ? c : materialCategory(material);
      if (kind === "langsung") {
        customer = String(form.get("customerName") ?? "").trim().slice(0, 160) || null;
        if (!customer) throw new UserError("Isi nama tamu penerima (bahan diantar langsung ke tamu).");
      }
    } else {
      if (kind === "sj") {
        sj = String(form.get("sjNumber") ?? "").trim().slice(0, 60) || null;
        if (!sj) throw new UserError("Bahan keluar dari IB wajib lewat surat jalan: isi No. surat jalan.");
        customer = String(form.get("customerName") ?? "").trim().slice(0, 160) || null;
      }
      const stock = await stockOf(db, material, unit, id);
      if (quantity > stock + 1e-9) throw new UserError(`Stok ${material} IBN di IB hanya ${stock.toLocaleString("id-ID")} ${unit}.`);
    }
    // Mengubah pembelian yang sudah masuk stok tidak boleh membuat stok bahan lamanya minus (sudah dikeluarkan).
    if (prev?.kind === "stok") {
      const others = await stockOf(db, prev.material, prev.unit, id);
      const same = materialKey(material, unit) === materialKey(prev.material, prev.unit);
      const after = others + (same ? (kind === "stok" ? quantity : direction === "keluar" ? -quantity : 0) : 0);
      if (after < -1e-9) throw new UserError(`${prev.material} dari pembelian ini sudah dikeluarkan; stok akan minus (${after.toLocaleString("id-ID")} ${prev.unit}).`);
    }
    const row: Row = { id: id || crypto.randomUUID(), move_date: moveDate, direction, kind, material, quantity, unit, total, supplier, for_product: forProduct, customer_name: customer, pay_account: payAccount, category, note, receipt_id: prev?.receipt_id ?? null };
    if (id) await db.run(sql`update ops_ibn_materials set move_date = ${moveDate}, direction = ${direction}, kind = ${kind}, material = ${material}, quantity = ${quantity}, unit = ${unit}, price = ${price}, total = ${total}, supplier = ${supplier}, for_product = ${forProduct}, customer_name = ${customer}, sj_number = ${sj}, pay_account = ${payAccount}, category = ${category}, note = ${note}, updated_at = unixepoch() where id = ${id}`);
    else await db.run(sql`insert into ops_ibn_materials (id, move_date, direction, kind, material, quantity, unit, price, total, supplier, for_product, customer_name, sj_number, pay_account, category, note, created_by, created_by_name) values (${row.id}, ${moveDate}, ${direction}, ${kind}, ${material}, ${quantity}, ${unit}, ${price}, ${total}, ${supplier}, ${forProduct}, ${customer}, ${sj}, ${payAccount}, ${category}, ${note}, ${user.id}, ${user.name})`);
    await syncPurchase(db, row, dueDate, user);
    return { id: row.id, kind };
  });
  if ("error" in res) return res;
  revalidatePath(PATH);
  revalidatePath("/anak-usaha/uditch");
  redirect(`${PATH}?ok=${res.kind}`);
}

export async function deleteIbnMaterial(id: string): Promise<{ ok?: string; error?: string }> {
  const res = await guard(async () => {
    const user = await editor();
    const db = await getDb();
    const r = await db.get<Row>(sql`select * from ops_ibn_materials where id = ${id}`);
    if (!r) throw new UserError("Catatan tidak ditemukan.");
    if (r.kind === "stok") {
      const stock = await stockOf(db, r.material, r.unit, id);
      if (stock < -1e-9) throw new UserError(`Tidak bisa dihapus: ${r.material} ini sudah dikeluarkan; stok akan minus (${stock.toLocaleString("id-ID")} ${r.unit}). Hapus catatan keluarnya dulu.`);
    }
    // Lepas efeknya dulu (Barang masuk, kas Lina, hutang) dengan memperlakukannya sebagai catatan keluar tanpa bayar.
    await syncPurchase(db, { ...r, direction: "keluar", kind: "pakai", pay_account: null }, null, user);
    await db.run(sql`delete from ops_ibn_materials where id = ${id}`);
    return { ok: "Catatan bahan baku dihapus." };
  });
  if ("error" in res) return { error: res.error };
  revalidatePath(PATH);
  revalidatePath("/anak-usaha/uditch");
  return res;
}
