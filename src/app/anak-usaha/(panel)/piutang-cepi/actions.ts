"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAnakWrite } from "@/lib/auth";
import { can } from "@/lib/roles";

const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
const JENIS = ["pinjam", "bayar"] as const;

/** Keuangan: pinjam & bayar. Cepi (izin ekspedisi): hanya mencatat pinjaman sendiri. */
async function boleh(jenis?: string) {
  const user = await requireAnakWrite("ekspedisi", "keuangan");
  if (can(user.roles, "keuangan")) return user;
  if (can(user.roles, "ekspedisi") && (jenis === undefined || jenis === "pinjam")) return user;
  throw new Error("Cepi hanya bisa mencatat pinjaman — pembayaran dicatat Keuangan.");
}

/** "1.250.000" / "1250000" → 1250000. */
const rupiah = (v: FormDataEntryValue | null) => Math.round(Number(String(v ?? "").replace(/[^\d.-]/g, "")) || 0);

export async function tambahPiutangCepi(fd: FormData) {
  const jenis = String(fd.get("jenis") || "pinjam").trim();
  const user = await boleh(jenis);
  const tanggal = String(fd.get("tanggal") || "").trim();
  const jumlah = rupiah(fd.get("jumlah"));
  if (!TANGGAL.test(tanggal)) throw new Error("Tanggal wajib diisi.");
  if (!JENIS.includes(jenis as (typeof JENIS)[number])) throw new Error("Jenis harus pinjam atau bayar.");
  if (jumlah <= 0) throw new Error("Jumlah harus lebih dari nol.");
  const db = await getDb();
  await db.insert(schema.cepiLoans).values({
    entryDate: tanggal,
    kind: jenis,
    amount: jumlah,
    method: String(fd.get("cara") || "").trim() || null,
    note: String(fd.get("catatan") || "").trim() || null,
    createdBy: user.id,
    createdByName: user.name,
  });
  revalidatePath("/anak-usaha/piutang-cepi");
}

export async function hapusPiutangCepi(fd: FormData) {
  const user = await boleh();
  const id = String(fd.get("id") || "");
  if (!id) return;
  const db = await getDb();
  const linked = await db.query.fleetCash.findFirst({ where: eq(schema.fleetCash.linkId, id) });
  if (linked) throw new Error("Pinjaman ini dicatat lewat Dana Cepi (jalur Pinjaman IB) — hapus dari halaman Dana Cepi.");
  if (!can(user.roles, "keuangan")) {
    // Cepi hanya boleh menghapus pinjaman yang dia catat sendiri.
    const row = await db.query.cepiLoans.findFirst({ where: eq(schema.cepiLoans.id, id) });
    if (!row || row.kind !== "pinjam" || row.createdBy !== user.id) throw new Error("Hanya pinjaman yang Anda catat sendiri yang bisa dihapus.");
  }
  await db.delete(schema.cepiLoans).where(eq(schema.cepiLoans.id, id));
  revalidatePath("/anak-usaha/piutang-cepi");
}
