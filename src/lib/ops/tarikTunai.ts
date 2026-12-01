// Tarik tunai ATM / pindah dana rekening → kas laci, dicatat otomatis berpasangan (permintaan pemilik 01/12/2026: "saldo ATM
// bisa di-convert otomatis lewat tarik tunai"). Satu tarik tunai = dua baris dengan source_key `tarik:<id>:tf` (rekening keluar)
// dan `tarik:<id>:cash` (kas masuk). Ubah / hapus salah satu baris → pasangannya ikut.
//  - U-Ditch: TF Lina keluar (C05) → Cash Lina masuk (M09), tabel ops_uditch_entries.
//  - IBN    : Rekening IBN keluar → Kas IBN masuk, akun 1-101, tabel ops_ibn_cash.
import { sql } from "drizzle-orm";
import type { getDb } from "@/db";

type Db = Awaited<ReturnType<typeof getDb>>;
export type TarikInput = { date: string; total: number; item: string; party: string | null; pic: string | null; note: string | null; byId: number | null; byName: string };

export const TARIK_UDITCH_CATS = ["M09", "C05"];
export const isTarikKey = (k: string | null | undefined) => Boolean(k && k.startsWith("tarik:"));
export const tarikPairId = (k: string) => k.split(":")[1];

/** U-Ditch: tulis / perbarui pasangan TF Lina → Cash Lina. */
export async function writeUditchTarik(db: Db, pairId: string, v: TarikInput) {
  const legs = [
    { key: `tarik:${pairId}:tf`, account: "tf_lina", direction: "keluar", category: "C05" },
    { key: `tarik:${pairId}:cash`, account: "cash_lina", direction: "masuk", category: "M09" },
  ];
  for (const l of legs) {
    const ex = await db.get<{ id: string }>(sql`select id from ops_uditch_entries where source_key = ${l.key}`);
    if (ex) await db.run(sql`update ops_uditch_entries set entry_date = ${v.date}, item = ${v.item}, total = ${Math.round(v.total)}, party = ${v.party}, pic = ${v.pic}, note = ${v.note}, updated_by_name = ${v.byName}, updated_at = unixepoch() where id = ${ex.id}`);
    else await db.run(sql`insert into ops_uditch_entries (id, entry_date, account, direction, item, party, total, category, note, pic, source_key, created_by, created_by_name, updated_by_name) values (${crypto.randomUUID()}, ${v.date}, ${l.account}, ${l.direction}, ${v.item}, ${v.party}, ${Math.round(v.total)}, ${l.category}, ${v.note}, ${v.pic}, ${l.key}, ${v.byId}, ${v.byName}, ${v.byName})`);
  }
}

export async function deleteUditchTarik(db: Db, pairId: string) {
  await db.run(sql`delete from ops_uditch_entries where source_key in (${`tarik:${pairId}:tf`}, ${`tarik:${pairId}:cash`})`);
}

/** IBN: tulis / perbarui pasangan Rekening IBN → Kas IBN (akun 1-101). */
export async function writeIbnTarik(db: Db, pairId: string, v: TarikInput) {
  const legs = [
    { key: `tarik:${pairId}:tf`, account: "tf_ibn", direction: "keluar" },
    { key: `tarik:${pairId}:cash`, account: "kas_ibn", direction: "masuk" },
  ];
  const last = await db.get<{ s: number | null }>(sql`select max(sort) s from ops_ibn_cash where entry_date = ${v.date}`);
  let sort = Number(last?.s ?? 0);
  for (const l of legs) {
    const ex = await db.get<{ id: string }>(sql`select id from ops_ibn_cash where source_key = ${l.key}`);
    if (ex) await db.run(sql`update ops_ibn_cash set entry_date = ${v.date}, item = ${v.item}, total = ${Math.round(v.total)}, party = ${v.party}, pic = ${v.pic}, note = ${v.note}, updated_by_name = ${v.byName}, updated_at = unixepoch() where id = ${ex.id}`);
    else await db.run(sql`insert into ops_ibn_cash (id, entry_date, account, direction, akun, item, party, pic, total, note, source_key, sort, created_by, created_by_name, updated_by_name) values (${crypto.randomUUID()}, ${v.date}, ${l.account}, ${l.direction}, '1-101', ${v.item}, ${v.party}, ${v.pic}, ${Math.round(v.total)}, ${v.note}, ${l.key}, ${++sort}, ${v.byId}, ${v.byName}, ${v.byName})`);
  }
}

export async function deleteIbnTarik(db: Db, pairId: string) {
  await db.run(sql`delete from ops_ibn_cash where source_key in (${`tarik:${pairId}:tf`}, ${`tarik:${pairId}:cash`})`);
}
