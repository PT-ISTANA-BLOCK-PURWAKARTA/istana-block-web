"use server";

// Operational U-Ditch · Input banyak transaksi sekaligus (seperti Zahir). Tiap baris = satu transaksi; satu transaksi boleh
// dibayar dari 2 sumber dana (mis. Rp6 jt TF Lina + Rp4 jt Cash Lina) → tersimpan 2 baris buku kas dengan keterangan sama.
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireAnak } from "@/lib/auth";
import { guard, UserError } from "@/lib/erp/server";
import { isDate } from "@/lib/erp/util";
import { ACCOUNT_BY_KEY, CATEGORY_BY_CODE, type UditchAccount, type UditchCategoryCode } from "@/lib/ops/uditch";
import { can } from "@/lib/roles";

export type BatchRow = {
  entryDate: string;
  direction: "masuk" | "keluar";
  item: string;
  party: string;
  category: string;
  account1: string;
  amount1: string;
  account2: string;
  amount2: string;
  pic: string;
  note: string;
};

const rupiah = (s: string) => { const v = Number(String(s ?? "").replace(/[^\d,-]/g, "").replace(",", ".")); return Number.isFinite(v) ? Math.round(v) : 0; };
const rp = (v: number) => `Rp ${v.toLocaleString("id-ID")}`;

export async function saveUditchBatch(rows: BatchRow[]): Promise<{ ok?: string; error?: string }> {
  const res = await guard(async () => {
    const user = await requireAnak("uditch", "keuangan");
    if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) throw new UserError("Hanya PIC U-Ditch (Lina) atau Keuangan yang boleh mengisi buku kas U-Ditch.");
    const filled = (rows ?? []).filter((r) => r && (r.item?.trim() || rupiah(r.amount1) || rupiah(r.amount2)));
    if (!filled.length) throw new UserError("Isi minimal satu baris transaksi.");
    if (filled.length > 100) throw new UserError("Maksimal 100 baris sekali simpan.");
    const values: (typeof schema.uditchEntries.$inferInsert)[] = [];
    const problems: string[] = [];
    filled.forEach((r, i) => {
      const no = `Baris ${i + 1}`;
      const direction = r.direction === "masuk" ? "masuk" : "keluar";
      const item = String(r.item ?? "").trim().slice(0, 300);
      if (!isDate(r.entryDate)) return problems.push(`${no}: tanggal belum diisi.`);
      if (!item) return problems.push(`${no}: isi keterangan / nama barang.`);
      const parts = [[r.account1, rupiah(r.amount1)], [r.account2, rupiah(r.amount2)]].filter(([, a]) => (a as number) > 0) as [string, number][];
      if (!parts.length) return problems.push(`${no}: isi nominal.`);
      if (parts.some(([acc]) => !ACCOUNT_BY_KEY[acc as UditchAccount])) return problems.push(`${no}: pilih sumber dana untuk setiap nominal.`);
      if (parts.length === 2 && parts[0][0] === parts[1][0]) return problems.push(`${no}: sumber dana ke-2 harus berbeda dari yang pertama.`);
      const category = r.category && CATEGORY_BY_CODE[r.category as UditchCategoryCode] ? r.category : null;
      const total = parts.reduce((s, [, a]) => s + a, 0);
      const split = parts.length === 2 ? `Dibayar 2 sumber dana: ${parts.map(([acc, a]) => `${ACCOUNT_BY_KEY[acc as UditchAccount].label} ${rp(a)}`).join(" + ")} (total ${rp(total)})` : null;
      for (const [acc, amount] of parts) {
        values.push({
          entryDate: r.entryDate, account: acc, direction, item, total: amount, category,
          party: String(r.party ?? "").trim().slice(0, 160) || null,
          note: [String(r.note ?? "").trim().slice(0, 300), split].filter(Boolean).join(" · ") || null,
          pic: String(r.pic ?? "").trim() || null,
          createdBy: user.id, createdByName: user.name,
        });
      }
    });
    if (problems.length) throw new UserError(problems.slice(0, 6).join(" "));
    const db = await getDb();
    for (let i = 0; i < values.length; i += 20) await db.insert(schema.uditchEntries).values(values.slice(i, i + 20));
    return { ok: `${filled.length} transaksi tersimpan (${values.length} baris buku kas).` };
  });
  revalidatePath("/anak-usaha/uditch");
  return res;
}
