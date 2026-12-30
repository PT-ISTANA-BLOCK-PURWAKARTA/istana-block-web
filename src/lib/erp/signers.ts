// Penanda tangan dokumen kantor (surat penawaran, invoice): akun pemilik / keuangan / pimpinan, TTD dari gambar profil.
import { sql } from "drizzle-orm";
import type { getDb } from "@/db";
import type { Signer } from "@/lib/erp/quotation";
import { normalizeRoles, titlesOf } from "@/lib/roles";
import { suggestedPrice } from "./uditchPrice";

export async function documentSigners(db: Awaited<ReturnType<typeof getDb>>): Promise<Signer[]> {
  const rows = await db.all<{ id: number; name: string; roles: string; signature_key: string | null; job_title: string; sign_title: string }>(
    sql`select id, name, roles, signature_key, job_title, sign_title from users where email is not null and (roles like '%"owner"%' or roles like '%"keuangan"%' or roles like '%"pimpinan"%') order by name`,
  );
  return rows.map((r) => {
    let roles: unknown = [];
    try { roles = JSON.parse(r.roles); } catch { roles = []; }
    return { id: r.id, name: r.name, title: titlesOf({ roles: normalizeRoles(roles), jobTitle: r.job_title, signTitle: r.sign_title }).sign, hasSignature: Boolean(r.signature_key) };
  });
}

/** Nama barang untuk saran isian: barang aktif di data persediaan. */
/** Barang yang boleh dijual di invoice: barang jadi aktif yang dilacak stoknya (daftar Stok Barang), dengan sisa stok. */
export async function stockProducts(db: Awaited<ReturnType<typeof getDb>>): Promise<{ name: string; unit: string; stock: number; suggest?: number }[]> {
  const rows = await db.all<{ name: string; unit: string; stock: number }>(sql`select i.name, i.unit, coalesce((select sum(m.qty) from inv_stock_moves m where m.item_id = i.id), 0) stock
    from fin_items i where i.active = 1 and i.kind = 'barang_jadi' and i.track_stock = 1 order by i.name`);
  return rows.map((r) => { const suggest = suggestedPrice(r.name); return suggest ? { ...r, suggest } : r; });
}

/** Pelanggan terdaftar untuk isian Kepada di invoice. */
export async function customerPicks(db: Awaited<ReturnType<typeof getDb>>): Promise<{ name: string; phone: string; address: string }[]> {
  const rows = await db.all<{ name: string; phone: string | null; address: string | null }>(sql`select name, phone, address from fin_contacts where active = 1 and kind <> 'pemasok' and kind <> 'karyawan' order by name limit 3000`);
  return rows.map((r) => ({ name: r.name, phone: r.phone ?? "", address: r.address ?? "" }));
}

export async function productNames(db: Awaited<ReturnType<typeof getDb>>): Promise<string[]> {
  const rows = await db.all<{ name: string }>(sql`select distinct name from fin_items where active = 1 order by name`);
  return rows.map((r) => r.name);
}
