"use server";

// Hutang Ekspedisi (Cepi & Keuangan, keputusan pemilik 30/11/2026): hutang lain (bengkel, pinjaman pihak lain, dll.) dan
// pembayarannya. Dibayar dari Dana Cepi → saldo Dana Cepi berkurang; dibayar kantor IB → Dana Cepi tidak berubah.
// Tabel sama dengan hutang U-Ditch (ops_uditch_debts) dengan unit = 'ekspedisi'.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb } from "@/db";
import { requireAnakWrite } from "@/lib/auth";
import { guard, UserError } from "@/lib/erp/server";
import { isDate, parseRupiah } from "@/lib/erp/util";
import { isEkspedisiPayAccount } from "@/lib/ops/danaCepi";
import { can } from "@/lib/roles";

const PATH = "/anak-usaha/hutang-piutang-ekspedisi";
async function editor() {
  const user = await requireAnakWrite("ekspedisi", "keuangan");
  if (!can(user.roles, "keuangan") && !can(user.roles, "ekspedisi")) throw new UserError("Hanya PIC Kendaraan (Cepi) atau Keuangan yang boleh mengubah hutang Ekspedisi.");
  return user;
}
function segarkan() {
  revalidatePath(PATH);
  revalidatePath("/anak-usaha/dana-cepi");
}

export async function saveDebtEkspedisi(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const user = await editor();
    const db = await getDb();
    const id = String(form.get("id") ?? "");
    const debtDate = String(form.get("debtDate") ?? "");
    if (!isDate(debtDate)) throw new UserError("Isi tanggal hutang.");
    const supplier = String(form.get("supplier") ?? "").trim().slice(0, 160);
    if (supplier.length < 2) throw new UserError("Isi nama pihak yang dihutangi (bengkel, toko, pemberi pinjaman).");
    const amount = Math.round(parseRupiah(form.get("amount")));
    if (!(amount > 0)) throw new UserError("Isi jumlah hutang.");
    const due = String(form.get("dueDate") ?? "");
    const description = String(form.get("description") ?? "").trim().slice(0, 300);
    const note = String(form.get("note") ?? "").trim().slice(0, 500);
    const now = Math.floor(Date.now() / 1000);
    if (id) {
      const d = await db.get<{ source_key: string | null }>(sql`select source_key from ops_uditch_debts where id = ${id} and unit = 'ekspedisi'`);
      if (!d) throw new UserError("Hutang tidak ditemukan.");
      if (d.source_key) throw new UserError("Hutang ini dibuat dari Dana Cepi (Pinjaman lain) — ubah dari halaman Dana Cepi.");
      const paid = await db.get<{ s: number }>(sql`select coalesce(sum(amount), 0) s from ops_uditch_debt_payments where debt_id = ${id}`);
      if ((paid?.s ?? 0) > amount + 0.5) throw new UserError("Jumlah hutang tidak boleh lebih kecil dari yang sudah dibayar.");
      await db.run(sql`update ops_uditch_debts set debt_date = ${debtDate}, supplier = ${supplier}, description = ${description}, amount = ${amount}, due_date = ${isDate(due) ? due : null}, note = ${note}, updated_by_name = ${user.name}, updated_at = ${now} where id = ${id}`);
      return { id };
    }
    const newId = crypto.randomUUID();
    await db.run(sql`insert into ops_uditch_debts (id, debt_date, supplier, description, amount, due_date, category, note, unit, created_by, created_by_name, updated_by_name) values (${newId}, ${debtDate}, ${supplier}, ${description}, ${amount}, ${isDate(due) ? due : null}, null, ${note}, 'ekspedisi', ${user.id}, ${user.name}, ${user.name})`);
    return { id: newId };
  });
  if ("error" in res) return res;
  segarkan();
  redirect(`${PATH}/${res.id}?ok=1`);
}

export async function deleteDebtEkspedisi(id: string): Promise<{ ok?: string; error?: string }> {
  const res = await guard(async () => {
    await editor();
    const db = await getDb();
    const d = await db.get<{ source_key: string | null }>(sql`select source_key from ops_uditch_debts where id = ${id} and unit = 'ekspedisi'`);
    if (!d) throw new UserError("Hutang tidak ditemukan.");
    if (d.source_key) throw new UserError("Hutang ini dibuat dari Dana Cepi (Pinjaman lain) — hapus dari halaman Dana Cepi.");
    await db.run(sql`delete from ops_uditch_debt_payments where debt_id = ${id}`);
    await db.run(sql`delete from ops_uditch_debts where id = ${id}`);
    return { ok: true };
  });
  if ("error" in res) return { error: res.error };
  segarkan();
  redirect(`${PATH}?tab=hutang`);
}

export async function payDebtEkspedisi(_prev: FormState, form: FormData): Promise<FormState> {
  const debtId = String(form.get("debtId") ?? "");
  const res = await guard(async () => {
    const user = await editor();
    const db = await getDb();
    const d = await db.get<{ amount: number }>(sql`select amount from ops_uditch_debts where id = ${debtId} and unit = 'ekspedisi'`);
    if (!d) throw new UserError("Hutang tidak ditemukan.");
    const payDate = String(form.get("payDate") ?? "");
    if (!isDate(payDate)) throw new UserError("Isi tanggal bayar.");
    const amount = Math.round(parseRupiah(form.get("amount")));
    if (!(amount > 0)) throw new UserError("Isi jumlah bayar.");
    const account = String(form.get("account") ?? "");
    if (!isEkspedisiPayAccount(account)) throw new UserError("Pilih dibayar dari Dana Cepi atau kantor IB.");
    const paid = await db.get<{ s: number }>(sql`select coalesce(sum(amount), 0) s from ops_uditch_debt_payments where debt_id = ${debtId}`);
    if ((paid?.s ?? 0) + amount > d.amount + 0.5) throw new UserError(`Melebihi sisa hutang (Rp ${Math.round(d.amount - (paid?.s ?? 0)).toLocaleString("id-ID")}).`);
    await db.run(sql`insert into ops_uditch_debt_payments (id, debt_id, pay_date, amount, account, note, created_by_name) values (${crypto.randomUUID()}, ${debtId}, ${payDate}, ${amount}, ${account}, ${String(form.get("note") ?? "").trim().slice(0, 300)}, ${user.name})`);
    return { ok: true };
  });
  if ("error" in res) return res;
  segarkan();
  redirect(`${PATH}/${debtId}?ok=bayar`);
}

export async function deletePayEkspedisi(id: string): Promise<{ ok?: string; error?: string }> {
  const res = await guard(async () => {
    await editor();
    const db = await getDb();
    await db.run(sql`delete from ops_uditch_debt_payments where id = ${id} and debt_id in (select id from ops_uditch_debts where unit = 'ekspedisi')`);
    return { ok: "Pembayaran dihapus." };
  });
  if ("error" in res) return { error: res.error };
  segarkan();
  return res;
}
