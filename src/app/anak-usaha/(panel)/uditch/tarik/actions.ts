"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb } from "@/db";
import { requireAnakWrite } from "@/lib/auth";
import { guard, UserError } from "@/lib/erp/server";
import { isDate, parseRupiah } from "@/lib/erp/util";
import { can } from "@/lib/roles";
import { writeIbnTarik, writeUditchTarik } from "@/lib/ops/tarikTunai";

async function read(form: FormData) {
  const user = await requireAnakWrite("uditch", "keuangan");
  if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) throw new UserError("Hanya PIC U-Ditch / IBN (Lina) atau Keuangan yang boleh mencatat tarik tunai.");
  const date = String(form.get("date") ?? "");
  if (!isDate(date)) throw new UserError("Isi tanggal.");
  const total = Math.round(parseRupiah(String(form.get("amount") ?? "")));
  if (!(total > 0)) throw new UserError("Isi jumlah tarik tunai.");
  return {
    user,
    v: { date, total, item: String(form.get("item") ?? "").trim().slice(0, 300) || "Tarik tunai ATM", party: String(form.get("party") ?? "").trim().slice(0, 120) || null, pic: String(form.get("pic") ?? "").trim() || null, note: null, byId: user.id, byName: user.name },
  };
}

/** U-Ditch: TF Lina → Cash Lina. */
export async function saveTarikUditch(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const { v } = await read(form);
    await writeUditchTarik(await getDb(), crypto.randomUUID(), v);
    return {};
  });
  if ("error" in res) return res;
  revalidatePath("/anak-usaha/uditch");
  redirect("/anak-usaha/uditch?ok=tarik");
}

/** IBN: Rekening IBN → Kas IBN. */
export async function saveTarikIbn(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const { v } = await read(form);
    await writeIbnTarik(await getDb(), crypto.randomUUID(), v);
    return {};
  });
  if ("error" in res) return res;
  revalidatePath("/anak-usaha/ibn");
  redirect("/anak-usaha/ibn?ok=tarik");
}
