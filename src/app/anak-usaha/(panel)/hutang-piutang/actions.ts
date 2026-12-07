"use server";

// Hutang U-Ditch (dicatat Lina): tambah/ubah/hapus hutang, catat pembayaran. Tiap pembayaran otomatis menjadi uang keluar
// di Operational U-Ditch (TF / Cash Lina, kategori hutangnya) sehingga saldo Lina berkurang. Piutang = invoice belum lunas (otomatis).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb } from "@/db";
import { requireAnakWrite } from "@/lib/auth";
import { guard, UserError } from "@/lib/erp/server";
import { isDate, parseRupiah } from "@/lib/erp/util";
import { CATEGORY_BY_CODE, type UditchCategoryCode } from "@/lib/ops/uditch";
import { isLinaAccount, setLinkedEntry } from "@/lib/ops/uditchLinks";
import { can } from "@/lib/roles";

const PATH = "/anak-usaha/hutang-piutang";
async function editor() {
  const user = await requireAnakWrite("uditch", "keuangan");
  if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) throw new UserError("Hanya PIC U-Ditch (Lina) atau Keuangan yang boleh mengubah hutang U-Ditch.");
  return user;
}
const cat = (v: FormDataEntryValue | null) => { const c = String(v ?? ""); return c && CATEGORY_BY_CODE[c as UditchCategoryCode] ? c : null; };
type Debt = { id: string; supplier: string; description: string; category: string | null };
type Pay = { id: string; debt_id: string; pay_date: string; amount: number; account: string; note: string };

/** Baris buku kas Lina untuk satu pembayaran hutang. */
export async function syncDebtPayment(db: Awaited<ReturnType<typeof getDb>>, p: Pay, d: Debt, byName: string) {
  await setLinkedEntry(db, `hutang:${p.id}`, {
    entryDate: p.pay_date, account: p.account, direction: "keluar", total: p.amount, category: d.category,
    item: `Bayar hutang ${d.supplier}${d.description ? ` — ${d.description}` : ""}`, party: d.supplier,
    note: ["Otomatis dari Hutang Piutang U-Ditch", p.note].filter(Boolean).join(" · "),
  }, byName);
}

export async function saveDebt(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const user = await editor();
    const db = await getDb();
    const id = String(form.get("id") ?? "");
    const debtDate = String(form.get("debtDate") ?? "");
    if (!isDate(debtDate)) throw new UserError("Isi tanggal hutang.");
    const supplier = String(form.get("supplier") ?? "").trim().slice(0, 160);
    if (supplier.length < 2) throw new UserError("Isi nama pemasok / pihak yang dihutangi.");
    const amount = Math.round(parseRupiah(form.get("amount")));
    if (!(amount > 0)) throw new UserError("Isi jumlah hutang.");
    const due = String(form.get("dueDate") ?? "");
    const description = String(form.get("description") ?? "").trim().slice(0, 300);
    const note = String(form.get("note") ?? "").trim().slice(0, 500);
    const category = cat(form.get("category"));
    const now = Math.floor(Date.now() / 1000);
    if (id) {
      const paid = await db.get<{ s: number }>(sql`select coalesce(sum(amount), 0) s from ops_uditch_debt_payments where debt_id = ${id}`);
      if ((paid?.s ?? 0) > amount + 0.5) throw new UserError("Jumlah hutang tidak boleh lebih kecil dari yang sudah dibayar.");
      await db.run(sql`update ops_uditch_debts set debt_date = ${debtDate}, supplier = ${supplier}, description = ${description}, amount = ${amount}, due_date = ${isDate(due) ? due : null}, category = ${category}, note = ${note}, updated_by_name = ${user.name}, updated_at = ${now} where id = ${id}`);
      // Kategori / nama pemasok ikut ke baris kas pembayaran yang sudah ada.
      const pays = await db.all<Pay>(sql`select id, debt_id, pay_date, amount, account, note from ops_uditch_debt_payments where debt_id = ${id}`);
      for (const p of pays) await syncDebtPayment(db, p, { id, supplier, description, category }, user.name);
      return { id };
    }
    const newId = crypto.randomUUID();
    await db.run(sql`insert into ops_uditch_debts (id, debt_date, supplier, description, amount, due_date, category, note, created_by, created_by_name, updated_by_name) values (${newId}, ${debtDate}, ${supplier}, ${description}, ${amount}, ${isDate(due) ? due : null}, ${category}, ${note}, ${user.id}, ${user.name}, ${user.name})`);
    return { id: newId };
  });
  if ("error" in res) return res;
  revalidatePath(PATH);
  redirect(`${PATH}/${res.id}?ok=1`);
}

export async function deleteDebt(id: string): Promise<{ ok?: string; error?: string }> {
  const res = await guard(async () => {
    await editor();
    const db = await getDb();
    const src = await db.get<{ source_key: string | null }>(sql`select source_key from ops_uditch_debts where id = ${id}`);
    if (src?.source_key) throw new UserError("Hutang ini dibuat dari pembelian bahan baku IBN — hapus / ubah dari halaman Bahan Baku IBN.");
    const pays = await db.all<{ id: string }>(sql`select id from ops_uditch_debt_payments where debt_id = ${id}`);
    for (const p of pays) await setLinkedEntry(db, `hutang:${p.id}`, null, "");
    await db.run(sql`delete from ops_uditch_debt_payments where debt_id = ${id}`);
    await db.run(sql`delete from ops_uditch_debts where id = ${id}`);
    return { ok: true };
  });
  if ("error" in res) return { error: res.error };
  revalidatePath(PATH);
  redirect(PATH);
}

export async function payDebt(_prev: FormState, form: FormData): Promise<FormState> {
  const debtId = String(form.get("debtId") ?? "");
  const res = await guard(async () => {
    const user = await editor();
    const db = await getDb();
    const d = await db.get<Debt & { amount: number }>(sql`select id, supplier, description, category, amount from ops_uditch_debts where id = ${debtId}`);
    if (!d) throw new UserError("Hutang tidak ditemukan.");
    const payDate = String(form.get("payDate") ?? "");
    if (!isDate(payDate)) throw new UserError("Isi tanggal bayar.");
    const amount = Math.round(parseRupiah(form.get("amount")));
    if (!(amount > 0)) throw new UserError("Isi jumlah bayar.");
    const account = String(form.get("account") ?? "");
    if (!isLinaAccount(account)) throw new UserError("Pilih dibayar dari TF Lina atau Cash Lina.");
    const paid = await db.get<{ s: number }>(sql`select coalesce(sum(amount), 0) s from ops_uditch_debt_payments where debt_id = ${debtId}`);
    if ((paid?.s ?? 0) + amount > d.amount + 0.5) throw new UserError(`Melebihi sisa hutang (Rp ${Math.round(d.amount - (paid?.s ?? 0)).toLocaleString("id-ID")}).`);
    const p: Pay = { id: crypto.randomUUID(), debt_id: debtId, pay_date: payDate, amount, account, note: String(form.get("note") ?? "").trim().slice(0, 300) };
    await db.run(sql`insert into ops_uditch_debt_payments (id, debt_id, pay_date, amount, account, note, created_by_name) values (${p.id}, ${debtId}, ${payDate}, ${amount}, ${account}, ${p.note}, ${user.name})`);
    await syncDebtPayment(db, p, d, user.name);
    return { ok: true };
  });
  if ("error" in res) return res;
  revalidatePath(PATH);
  revalidatePath("/anak-usaha/uditch");
  redirect(`${PATH}/${debtId}?ok=bayar`);
}

export async function deleteDebtPayment(id: string): Promise<{ ok?: string; error?: string }> {
  const res = await guard(async () => {
    await editor();
    const db = await getDb();
    await setLinkedEntry(db, `hutang:${id}`, null, "");
    await db.run(sql`delete from ops_uditch_debt_payments where id = ${id}`);
    return { ok: "Pembayaran dihapus; baris kasnya di Operational U-Ditch ikut dihapus." };
  });
  if ("error" in res) return { error: res.error };
  revalidatePath(PATH);
  return res;
}
