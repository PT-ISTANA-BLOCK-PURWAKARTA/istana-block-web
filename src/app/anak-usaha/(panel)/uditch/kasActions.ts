"use server";

// Operational U-Ditch · Kas Keluar / Kas Masuk gaya Zahir (permintaan pemilik 30/11/2026: UI seperti Kas Masuk / Kas Keluar
// Keuangan, langsung banyak rincian). Satu bukti = satu sumber dana + nama + tanggal; tiap baris Alokasi Dana (kategori,
// keterangan, nilai) tersimpan sebagai satu baris buku kas U-Ditch.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb, schema } from "@/db";
import { requireAnakWrite } from "@/lib/auth";
import { guard, parseRows, UserError } from "@/lib/erp/server";
import { isDate, parseRupiah } from "@/lib/erp/util";
import { ACCOUNT_BY_KEY, CATEGORY_BY_CODE, type UditchAccount, type UditchCategoryCode } from "@/lib/ops/uditch";
import { can } from "@/lib/roles";
import { TARIK_UDITCH_CATS, writeUditchTarik } from "@/lib/ops/tarikTunai";

export async function saveUditchKas(_prev: FormState, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind")) === "masuk" ? "masuk" : "keluar";
  const res = await guard(async () => {
    const user = await requireAnakWrite("uditch", "keuangan");
    if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) throw new UserError("Hanya PIC U-Ditch (Lina) atau Keuangan yang boleh mengisi buku kas U-Ditch.");
    const account = String(form.get("account") ?? "") as UditchAccount;
    if (!ACCOUNT_BY_KEY[account]) throw new UserError("Pilih sumber dana (akun kas).");
    const date = String(form.get("date") ?? "");
    if (!isDate(date)) throw new UserError("Isi tanggal.");
    const party = String(form.get("party") ?? "").trim().slice(0, 160) || null;
    const memo = String(form.get("memo") ?? "").trim().slice(0, 300);
    const pic = String(form.get("pic") ?? "").trim() || null;
    const lines = parseRows(form.get("lines"))
      .map((r) => ({ category: String(r.category ?? ""), item: String(r.item ?? "").trim().slice(0, 300), amount: Math.round(parseRupiah(r.amount)) }))
      .filter((l) => l.category || l.item || l.amount);
    if (!lines.length) throw new UserError("Isi minimal satu baris Alokasi Dana.");
    lines.forEach((l, i) => {
      if (!(l.amount > 0)) throw new UserError(`Baris ${i + 1}: isi nilai.`);
      if (!l.item && !memo) throw new UserError(`Baris ${i + 1}: isi keterangan (atau Memo).`);
      if (l.category && !CATEGORY_BY_CODE[l.category as UditchCategoryCode]) throw new UserError(`Baris ${i + 1}: kategori tidak dikenal.`);
    });
    const db = await getDb();
    // Tarik tunai (M09 / C05): selalu dicatat berpasangan TF Lina keluar → Cash Lina masuk, apa pun sumber dana yang dipilih.
    for (const l of lines.filter((x) => TARIK_UDITCH_CATS.includes(x.category))) {
      await writeUditchTarik(db, crypto.randomUUID(), { date, total: l.amount, item: l.item || memo || "Tarik tunai", party, pic, note: l.item && memo ? memo : null, byId: user.id, byName: user.name });
    }
    const normal = lines.filter((x) => !TARIK_UDITCH_CATS.includes(x.category));
    if (normal.length) await db.insert(schema.uditchEntries).values(normal.map((l) => ({
      entryDate: date, account, direction: kind, item: l.item || memo, total: l.amount, category: l.category || null,
      party, note: l.item && memo ? memo : null, pic, createdBy: user.id, createdByName: user.name,
    })));
    return { n: lines.length, total: lines.reduce((s, l) => s + l.amount, 0) };
  });
  if ("error" in res) return res;
  revalidatePath("/anak-usaha/uditch");
  redirect(`/anak-usaha/uditch/kas?jenis=${kind}&ok=${res.n}&total=${res.total}`);
}
