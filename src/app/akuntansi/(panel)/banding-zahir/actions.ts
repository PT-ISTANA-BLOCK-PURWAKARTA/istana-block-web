"use server";

// Banding Zahir: simpan hasil banding PDF Zahir vs web, review per baris (sudah dicek / perlu koreksi + catatan), hapus.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb } from "@/db";
import { requireModuleWrite } from "@/lib/auth";
import { guard, UserError } from "@/lib/erp/server";
import { isDate } from "@/lib/erp/util";
import { compareZahir } from "@/lib/erp/zahirCompare";
import type { ZahirReport } from "@/lib/erp/zahirPdf";

const PATH = "/akuntansi/banding-zahir";

/** Terima hasil urai PDF (JSON dari peramban), bandingkan dengan data web, simpan sebagai satu sesi banding. */
export async function saveCompare(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const user = await requireModuleWrite("keuangan");
    let report: ZahirReport;
    try { report = JSON.parse(String(form.get("report") ?? "")); } catch { throw new UserError("Isi PDF tidak terbaca. Pilih ulang berkasnya."); }
    if (!report || !["piutang", "hutang", "akun"].includes(report.kind) || !Array.isArray(report.rows)) throw new UserError("Jenis laporan Zahir tidak dikenali.");
    if (!report.rows.length) throw new UserError("Tidak ada baris yang terbaca di laporan ini.");
    if (report.rows.length > 5000) throw new UserError("Laporan terlalu besar (maks. 5.000 baris).");
    const asOf = String(form.get("asOf") ?? "") || report.asOf || "";
    if (!isDate(asOf)) throw new UserError("Isi tanggal laporan Zahir.");
    report.asOf = asOf;
    const db = await getDb();
    const { items, zahirTotal, webTotal } = await compareZahir(db, report);
    const counts = items.reduce<Record<string, number>>((c, i) => ({ ...c, [i.status]: (c[i.status] ?? 0) + 1 }), {});
    const id = crypto.randomUUID();
    await db.run(sql`insert into zh_compare_runs (id, kind, title, as_of, file_name, zahir_total, web_total, counts, created_by, created_by_name)
      values (${id}, ${report.kind}, ${String(report.title).slice(0, 120)}, ${asOf}, ${String(form.get("fileName") ?? "").slice(0, 200)}, ${zahirTotal}, ${webTotal}, ${JSON.stringify(counts)}, ${user.id}, ${user.name})`);
    // Urutan: beda, hanya Zahir, hanya web, lalu cocok — selisih tampil paling atas untuk direview.
    const order: Record<string, number> = { beda: 0, hanya_zahir: 1, hanya_web: 2, cocok: 3 };
    const sorted = [...items].sort((a, b) => order[a.status] - order[b.status] || Math.abs(b.diff) - Math.abs(a.diff));
    // D1 ±100 parameter per perintah → 7 baris (13 kolom) per insert.
    for (let i = 0; i < sorted.length; i += 7) {
      const part = sorted.slice(i, i + 7).map((it, j) => sql`(${crypto.randomUUID()}, ${id}, ${i + j}, ${it.status}, ${it.key}, ${it.label}, ${it.party}, ${it.zahir}, ${it.web}, ${it.diff}, ${it.webRef}, ${it.webLink}, ${it.status === "cocok" ? "oke" : "belum"})`);
      await db.run(sql`insert into zh_compare_items (id, run_id, sort, status, key, label, party, zahir, web, diff, web_ref, web_link, review) values ${sql.join(part, sql`, `)}`);
    }
    return { id };
  });
  if ("error" in res) return res;
  revalidatePath(PATH);
  redirect(`${PATH}/${res.id}`);
}

/** Review satu baris: oke (sudah dicek, tidak perlu tindakan) / koreksi (perlu dibetulkan) / belum, dengan catatan. */
export async function reviewItem(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const user = await requireModuleWrite("keuangan");
    const id = String(form.get("id") ?? "");
    const review = String(form.get("review") ?? "");
    if (!["oke", "koreksi", "belum"].includes(review)) throw new UserError("Pilih hasil review.");
    const note = String(form.get("note") ?? "").trim().slice(0, 500);
    const db = await getDb();
    const row = await db.get<{ run_id: string }>(sql`select run_id from zh_compare_items where id = ${id}`);
    if (!row) throw new UserError("Baris tidak ditemukan.");
    await db.run(sql`update zh_compare_items set review = ${review}, note = ${note}, reviewed_by_name = ${user.name}, reviewed_at = unixepoch() where id = ${id}`);
    return { ok: "Review tersimpan.", run: row.run_id };
  });
  if ("error" in res) return res;
  revalidatePath(`${PATH}/${res.run}`);
  return { ok: res.ok };
}

export async function deleteRun(id: string): Promise<{ ok?: string; error?: string }> {
  await requireModuleWrite("keuangan");
  const db = await getDb();
  await db.run(sql`delete from zh_compare_items where run_id = ${id}`);
  await db.run(sql`delete from zh_compare_runs where id = ${id}`);
  revalidatePath(PATH);
  return { ok: "Banding dihapus." };
}
