// Baris Operational U-Ditch (buku kas Lina) yang dibuat otomatis dari fitur lain di bagian U-Ditch Anak Perusahaan:
// pembayaran hutang (hutang:<id>), pembelian bahan baku IBN yang dibayar langsung (bahan:<id>), slip gaji U-Ditch (gaji:<id>).
// Satu baris per sumber (source_key); diperbarui saat sumbernya diubah, dihapus saat sumbernya dihapus.
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

type Db = Awaited<ReturnType<typeof getDb>>;

export const LINA_ACCOUNTS = [
  { value: "tf_lina", label: "TF Lina (transfer)" },
  { value: "cash_lina", label: "Cash Lina (tunai)" },
] as const;
export const isLinaAccount = (v: string) => v === "tf_lina" || v === "cash_lina";

export type LinkedEntry = {
  entryDate: string;
  account: string;
  direction: "masuk" | "keluar";
  item: string;
  total: number;
  category: string | null;
  party?: string | null;
  note?: string | null;
  qty?: number | null;
  price?: number | null;
};

/**
 * Tulis / perbarui / hapus baris buku kas Lina untuk satu sumber. `keepAccount`: bila baris sudah ada, sumber dana yang
 * mungkin sudah dipindah Lina di Operational U-Ditch dipertahankan (dipakai slip gaji).
 */
export async function setLinkedEntry(db: Db, sourceKey: string, v: LinkedEntry | null, byName: string, { keepAccount = false } = {}) {
  const existing = await db.query.uditchEntries.findFirst({ where: eq(schema.uditchEntries.sourceKey, sourceKey) });
  if (!v || !(v.total > 0)) {
    if (existing) await db.delete(schema.uditchEntries).where(eq(schema.uditchEntries.id, existing.id));
    return;
  }
  const values = {
    entryDate: v.entryDate,
    account: keepAccount && existing ? existing.account : v.account,
    direction: v.direction,
    item: v.item.slice(0, 300),
    total: Math.round(v.total),
    category: v.category,
    party: v.party ?? null,
    note: v.note ?? null,
    qty: v.qty ?? null,
    price: v.price ?? null,
  };
  if (existing) await db.update(schema.uditchEntries).set({ ...values, updatedByName: byName, updatedAt: new Date() }).where(eq(schema.uditchEntries.id, existing.id));
  else await db.insert(schema.uditchEntries).values({ ...values, sourceKey, createdByName: byName, updatedByName: byName });
}
