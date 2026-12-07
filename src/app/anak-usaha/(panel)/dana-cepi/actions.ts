"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAnakWrite } from "@/lib/auth";
import { DANA_CEPI_KINDS, type DanaCepiKind } from "@/lib/ops/danaCepi";
import { can } from "@/lib/roles";

const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

/** Setoran & Pinjaman IB dicatat Keuangan; Pinjaman lain boleh dicatat Cepi sendiri. Lihat src/lib/ops/danaCepi.ts. */
async function pengguna(kind: DanaCepiKind) {
  const user = await requireAnakWrite("ekspedisi", "keuangan");
  if (!can(user.roles, "keuangan") && !(kind === "pinjaman_lain" && can(user.roles, "ekspedisi"))) throw new Error("Tidak berhak mencatat dana Cepi.");
  return user;
}

/** "1.250.000" / "1250000" → 1250000. */
const rupiah = (v: FormDataEntryValue | null) => Math.round(Number(String(v ?? "").replace(/[^\d.-]/g, "")) || 0);
const jenisOf = (v: unknown): DanaCepiKind => (String(v ?? "") in DANA_CEPI_KINDS ? (String(v) as DanaCepiKind) : "setoran");

function segarkan() {
  revalidatePath("/anak-usaha/dana-cepi");
  revalidatePath("/anak-usaha/piutang-cepi");
  revalidatePath("/anak-usaha/hutang-piutang-ekspedisi");
}

export async function tambahDanaCepi(fd: FormData) {
  const kind = jenisOf(fd.get("jenis"));
  const user = await pengguna(kind);
  const tanggal = String(fd.get("tanggal") || "").trim();
  const jumlah = rupiah(fd.get("jumlah"));
  if (!TANGGAL.test(tanggal)) throw new Error("Tanggal wajib diisi.");
  if (jumlah <= 0) throw new Error("Jumlah harus lebih dari nol.");
  const source = String(fd.get("sumber") || "").trim().slice(0, 160) || null;
  if (kind === "pinjaman_lain" && !source) throw new Error("Isi nama pemberi pinjaman di kolom Dari / sumber.");
  const note = String(fd.get("catatan") || "").trim() || null;
  const jatuhTempo = String(fd.get("jatuhTempo") || "").trim();
  const db = await getDb();
  const id = crypto.randomUUID();
  let linkId: string | null = null;
  if (kind === "pinjaman_ib") {
    // Cepi berhutang ke IB → tercatat di Piutang Cepi (dibayar lewat cicilan / potongan di sana).
    linkId = crypto.randomUUID();
    await db.insert(schema.cepiLoans).values({ id: linkId, entryDate: tanggal, kind: "pinjam", amount: jumlah, method: null, note: `Masuk Dana Cepi${note ? ` · ${note}` : ""}`, createdBy: user.id, createdByName: user.name });
  } else if (kind === "pinjaman_lain") {
    // Pinjaman pihak lain → hutang Ekspedisi (dibayar di Hutang Piutang Ekspedisi).
    linkId = crypto.randomUUID();
    await db.run(sql`insert into ops_uditch_debts (id, debt_date, supplier, description, amount, due_date, category, note, source_key, unit, created_by, created_by_name, updated_by_name)
      values (${linkId}, ${tanggal}, ${source}, ${"Pinjaman masuk Dana Cepi"}, ${jumlah}, ${TANGGAL.test(jatuhTempo) ? jatuhTempo : null}, null, ${note ?? ""}, ${`danacepi:${id}`}, 'ekspedisi', ${user.id}, ${user.name}, ${user.name})`);
  }
  await db.insert(schema.fleetCash).values({ id, entryDate: tanggal, amount: jumlah, source, note, kind, linkId, createdBy: user.id, createdByName: user.name });
  segarkan();
}

export async function hapusDanaCepi(fd: FormData) {
  const id = String(fd.get("id") || "");
  if (!id) return;
  const db = await getDb();
  const row = await db.query.fleetCash.findFirst({ where: eq(schema.fleetCash.id, id) });
  if (!row) return;
  await pengguna(jenisOf(row.kind));
  if (row.kind === "pinjaman_lain" && row.linkId) {
    const paid = await db.get<{ n: number }>(sql`select count(*) n from ops_uditch_debt_payments where debt_id = ${row.linkId}`);
    if ((paid?.n ?? 0) > 0) throw new Error("Pinjaman ini sudah ada pembayarannya di Hutang Piutang Ekspedisi — hapus pembayarannya dulu.");
    await db.run(sql`delete from ops_uditch_debts where id = ${row.linkId}`);
  }
  if (row.kind === "pinjaman_ib" && row.linkId) await db.delete(schema.cepiLoans).where(eq(schema.cepiLoans.id, row.linkId));
  await db.delete(schema.fleetCash).where(eq(schema.fleetCash.id, id));
  segarkan();
}
