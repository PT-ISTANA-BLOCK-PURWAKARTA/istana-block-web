"use server";

// Bahan Baku & Stok U-Ditch: simpan / hapus catatan beli, pakai, koreksi. Lihat src/lib/ops/uditchMaterials.ts.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb } from "@/db";
import { requireAnakWrite } from "@/lib/auth";
import { guard, UserError } from "@/lib/erp/server";
import { isDate } from "@/lib/erp/util";
import { materialCategory } from "@/lib/ops/ibnMaterials";
import { CATEGORY_BY_CODE, type UditchCategoryCode } from "@/lib/ops/uditch";
import { isLinaAccount, setLinkedEntry } from "@/lib/ops/uditchLinks";
import { udMaterialKey, udStockDelta, type UdKind } from "@/lib/ops/uditchMaterials";
import { can } from "@/lib/roles";

const PATH = "/anak-usaha/stok-uditch";
type Db = Awaited<ReturnType<typeof getDb>>;
type Row = { id: string; move_date: string; kind: UdKind; material: string; quantity: number; unit: string; price: number; total: number; supplier: string | null; for_product: string | null; pay_account: string | null; category: string | null; note: string };

async function editor() {
  const user = await requireAnakWrite("uditch", "keuangan");
  if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) throw new UserError("Hanya PIC U-Ditch (Lina) atau Keuangan yang boleh mencatat bahan baku U-Ditch.");
  return user;
}
const num = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim(); if (!s) return null; const n = Number(s.replace(/\./g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };

async function stockOf(db: Db, material: string, unit: string, exceptId: string) {
  const rows = await db.all<{ material: string; unit: string; kind: string; quantity: number }>(sql`select material, unit, kind, quantity from ops_uditch_materials where id <> ${exceptId}`);
  const key = udMaterialKey(material, unit);
  return rows.filter((r) => udMaterialKey(r.material, r.unit) === key).reduce((s, r) => s + udStockDelta(r.kind, Number(r.quantity)), 0);
}

/** Uang: beli dibayar Lina → baris Operational U-Ditch; tempo → hutang U-Ditch. Selain itu dilepas. */
async function syncMoney(db: Db, r: Row | null, id: string, dueDate: string | null, user: { id: number; name: string }) {
  const key = `bahanud:${id}`;
  const label = r ? `Bahan baku U-Ditch: ${r.material} ${Number(r.quantity).toLocaleString("id-ID")} ${r.unit}${r.for_product ? ` untuk ${r.for_product}` : ""}` : "";
  const paidNow = r && r.kind === "beli" && r.pay_account && isLinaAccount(r.pay_account);
  await setLinkedEntry(db, key, paidNow ? { entryDate: r.move_date, account: r.pay_account!, direction: "keluar", item: label, total: r.total, category: r.category, party: r.supplier, qty: r.quantity, price: r.price || null, note: "Otomatis dari Bahan Baku U-Ditch" } : null, user.name);
  const debt = await db.get<{ id: string; paid: number }>(sql`select d.id, coalesce((select sum(amount) from ops_uditch_debt_payments p where p.debt_id = d.id), 0) paid from ops_uditch_debts d where d.source_key = ${key}`);
  if (r && r.kind === "beli" && r.pay_account === "tempo") {
    if (debt && debt.paid > r.total + 0.5) throw new UserError("Total pembelian lebih kecil dari hutang yang sudah dibayar.");
    if (debt) await db.run(sql`update ops_uditch_debts set debt_date = ${r.move_date}, supplier = ${r.supplier ?? "Pemasok"}, description = ${label}, amount = ${r.total}, due_date = ${dueDate}, category = ${r.category}, updated_by_name = ${user.name}, updated_at = unixepoch() where id = ${debt.id}`);
    else await db.run(sql`insert into ops_uditch_debts (id, debt_date, supplier, description, amount, due_date, category, note, source_key, unit, created_by, created_by_name, updated_by_name) values (${crypto.randomUUID()}, ${r.move_date}, ${r.supplier ?? "Pemasok"}, ${label}, ${r.total}, ${dueDate}, ${r.category}, '', ${key}, 'uditch', ${user.id}, ${user.name}, ${user.name})`);
  } else if (debt) {
    if (debt.paid > 0.5) throw new UserError("Hutang pembelian ini sudah ada pembayarannya — hapus pembayarannya dulu di Hutang Piutang U-Ditch.");
    await db.run(sql`delete from ops_uditch_debts where id = ${debt.id}`);
  }
}

export async function saveUditchMaterial(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const user = await editor();
    const db = await getDb();
    const id = String(form.get("id") ?? "") || crypto.randomUUID();
    const prev = await db.get<Row>(sql`select * from ops_uditch_materials where id = ${id}`);
    const kind = String(form.get("kind") ?? "") as UdKind;
    if (!["beli", "pakai", "koreksi"].includes(kind)) throw new UserError("Pilih jenis catatan.");
    const moveDate = String(form.get("moveDate") ?? "");
    if (!isDate(moveDate)) throw new UserError("Isi tanggal.");
    const material = String(form.get("material") ?? "").trim().slice(0, 120);
    if (!material) throw new UserError("Isi nama bahan baku.");
    const unit = String(form.get("unit") ?? "").trim() || "sak";
    const quantity = num(form.get("quantity"));
    if (quantity == null || quantity === 0 || (kind !== "koreksi" && quantity < 0)) throw new UserError(kind === "koreksi" ? "Isi selisih hitung fisik (boleh minus)." : "Isi jumlah lebih dari 0.");
    const forProduct = String(form.get("forProduct") ?? "").trim() || null;
    const note = String(form.get("note") ?? "").trim().slice(0, 300);
    let supplier: string | null = null, payAccount: string | null = null, category: string | null = null, price = 0, total = 0, dueDate: string | null = null;
    if (kind === "beli") {
      supplier = String(form.get("supplier") ?? "").trim().slice(0, 120) || null;
      if (!supplier) throw new UserError("Isi pemasok.");
      price = num(form.get("price")) ?? 0;
      total = num(form.get("total")) ?? Math.round(price * quantity);
      if (!(total > 0)) throw new UserError("Isi harga satuan atau total.");
      if (!price) price = Math.round(total / quantity);
      payAccount = String(form.get("payAccount") ?? "");
      if (!isLinaAccount(payAccount) && payAccount !== "tempo") throw new UserError("Pilih pembayaran: TF Lina, Cash Lina, atau tempo (hutang).");
      const due = String(form.get("dueDate") ?? "");
      dueDate = payAccount === "tempo" && isDate(due) ? due : null;
      const cat = String(form.get("category") ?? "");
      category = cat && CATEGORY_BY_CODE[cat as UditchCategoryCode] ? cat : materialCategory(material);
    } else {
      // Pakai: jangan sampai stok minus (kecuali koreksi).
      const stock = await stockOf(db, material, unit, id);
      if (kind === "pakai" && stock - quantity < -1e-9) throw new UserError(`Stok ${material} hanya ${stock.toLocaleString("id-ID")} ${unit}. Catat pembelian atau koreksi hitung fisik dulu.`);
    }
    if (prev) {
      // Mengubah catatan beli tidak boleh membuat stok yang sudah dipakai jadi minus.
      const after = (await stockOf(db, prev.material, prev.unit, id)) + (udMaterialKey(prev.material, prev.unit) === udMaterialKey(material, unit) ? udStockDelta(kind, quantity) : 0);
      if (after < -1e-9) throw new UserError(`Perubahan ini membuat stok ${prev.material} minus (${after.toLocaleString("id-ID")} ${prev.unit}).`);
      await db.run(sql`update ops_uditch_materials set move_date = ${moveDate}, kind = ${kind}, material = ${material}, quantity = ${quantity}, unit = ${unit}, price = ${price}, total = ${total}, supplier = ${supplier}, for_product = ${forProduct}, pay_account = ${payAccount}, category = ${category}, note = ${note}, updated_at = unixepoch() where id = ${id}`);
    } else {
      await db.run(sql`insert into ops_uditch_materials (id, move_date, kind, material, quantity, unit, price, total, supplier, for_product, pay_account, category, note, created_by, created_by_name) values (${id}, ${moveDate}, ${kind}, ${material}, ${quantity}, ${unit}, ${price}, ${total}, ${supplier}, ${forProduct}, ${payAccount}, ${category}, ${note}, ${user.id}, ${user.name})`);
    }
    const row: Row = { id, move_date: moveDate, kind, material, quantity, unit, price, total, supplier, for_product: forProduct, pay_account: payAccount, category, note };
    await syncMoney(db, row, id, dueDate, user);
    return {};
  });
  if ("error" in res) return res;
  revalidatePath(PATH);
  revalidatePath("/anak-usaha/uditch");
  redirect(`${PATH}?ok=1`);
}

export async function deleteUditchMaterial(id: string): Promise<{ ok?: string; error?: string }> {
  const res = await guard(async () => {
    const user = await editor();
    const db = await getDb();
    const r = await db.get<Row>(sql`select * from ops_uditch_materials where id = ${id}`);
    if (!r) throw new UserError("Catatan tidak ditemukan.");
    if (udStockDelta(r.kind, Number(r.quantity)) > 0) {
      const left = await stockOf(db, r.material, r.unit, id);
      if (left < -1e-9) throw new UserError(`Tidak bisa dihapus: ${r.material} ini sudah dipakai; stok akan minus (${left.toLocaleString("id-ID")} ${r.unit}).`);
    }
    await syncMoney(db, null, id, null, user);
    await db.run(sql`delete from ops_uditch_materials where id = ${id}`);
    return { ok: "Catatan dihapus." };
  });
  revalidatePath(PATH);
  revalidatePath("/anak-usaha/uditch");
  return res;
}
