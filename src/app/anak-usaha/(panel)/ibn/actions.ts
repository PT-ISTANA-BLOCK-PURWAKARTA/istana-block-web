"use server";

// Buku kas IBN · Kas Masuk / Kas Keluar gaya Zahir (permintaan pemilik 01/12/2026, sama seperti Kas U-Ditch): satu bukti =
// sumber dana + nama + PIC + tanggal; tiap baris Alokasi Dana (akun IBN, keterangan, nilai) jadi satu baris buku kas IBN.
// Ubah satu baris & hapus dari halaman Buku Kas IBN. Baris otomatis (invoice IBN / bahan baku IBN) diubah dari sumbernya.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb, schema } from "@/db";
import { requireAnakWrite } from "@/lib/auth";
import { guard, parseRows, UserError } from "@/lib/erp/server";
import { isDate, parseRupiah } from "@/lib/erp/util";
import { guessIbnService, IBN_ACCOUNT_LABEL, IBN_SERVICE_KIND_LABEL, IBN_VEHICLES, isIbnAkun } from "@/lib/ops/ibnCash";
import { can } from "@/lib/roles";
import { deleteIbnTarik, isTarikKey, tarikPairId, writeIbnTarik } from "@/lib/ops/tarikTunai";

const PATH = "/anak-usaha/ibn";
/** Log service (akun 5-203): mobil / jenis biaya / TF ke — ditebak dari keterangan, bisa dibetulkan lewat Ubah atau tab Service per mobil. */
const serviceFields = (akun: string | null, text: string) => {
  if (akun !== "5-203") return { vehicle: null, serviceKind: null, repairer: null };
  const g = guessIbnService(text);
  return { vehicle: g.vehicle, serviceKind: g.serviceKind, repairer: g.repairer };
};
async function editor() {
  const user = await requireAnakWrite("uditch", "keuangan");
  if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) throw new UserError("Hanya PIC IBN / U-Ditch (Lina) atau Keuangan yang boleh mengisi buku kas IBN.");
  return user;
}

export async function saveIbnKas(_prev: FormState, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind")) === "masuk" ? "masuk" : "keluar";
  const res = await guard(async () => {
    const user = await editor();
    const account = String(form.get("account") ?? "");
    if (!IBN_ACCOUNT_LABEL[account]) throw new UserError("Pilih sumber dana (akun kas).");
    const date = String(form.get("date") ?? "");
    if (!isDate(date)) throw new UserError("Isi tanggal.");
    const party = String(form.get("party") ?? "").trim().slice(0, 160) || null;
    const memo = String(form.get("memo") ?? "").trim().slice(0, 300);
    const pic = String(form.get("pic") ?? "").trim() || null;
    const lines = parseRows(form.get("lines"))
      .map((r) => ({ akun: String(r.category ?? ""), item: String(r.item ?? "").trim().slice(0, 300), amount: Math.round(parseRupiah(r.amount)) }))
      .filter((l) => l.akun || l.item || l.amount);
    if (!lines.length) throw new UserError("Isi minimal satu baris Alokasi Dana.");
    lines.forEach((l, i) => {
      if (!(l.amount > 0)) throw new UserError(`Baris ${i + 1}: isi nilai.`);
      if (!l.item && !memo) throw new UserError(`Baris ${i + 1}: isi keterangan (atau Memo).`);
      if (!l.akun) throw new UserError(`Baris ${i + 1}: pilih akun.`);
      if (!isIbnAkun(l.akun)) throw new UserError(`Baris ${i + 1}: akun tidak dikenal.`);
    });
    const db = await getDb();
    // Akun 1-101 = tarik tunai: selalu berpasangan Rekening IBN keluar → Kas IBN masuk.
    for (const l of lines.filter((x) => x.akun === "1-101")) {
      await writeIbnTarik(db, crypto.randomUUID(), { date, total: l.amount, item: l.item || memo || "Tarik tunai", party, pic, note: l.item && memo ? memo : null, byId: user.id, byName: user.name });
    }
    const normal = lines.filter((x) => x.akun !== "1-101");
    const last = await db.get<{ s: number | null }>(sql`select max(sort) s from ops_ibn_cash where entry_date = ${date}`);
    let sort = Number(last?.s ?? 0);
    if (normal.length) await db.insert(schema.ibnCash).values(normal.map((l) => ({
      entryDate: date, account, direction: kind, akun: l.akun, item: l.item || memo, total: l.amount, service: l.akun === "5-203",
      ...serviceFields(l.akun, `${l.item || memo} ${party ?? ""}`),
      party, note: l.item && memo ? memo : null, pic, sort: ++sort, createdBy: user.id, createdByName: user.name,
    })));
    return { n: lines.length, total: lines.reduce((s, l) => s + l.amount, 0) };
  });
  if ("error" in res) return res;
  revalidatePath(PATH);
  redirect(`${PATH}/kas?jenis=${kind}&ok=${res.n}&total=${res.total}`);
}

/** Ubah satu baris buku kas IBN (tanggal, arah, akun, keterangan, nama, PIC, nilai, catatan). */
export async function updateIbnEntry(_prev: FormState, form: FormData): Promise<FormState> {
  const back = String(form.get("back") ?? PATH);
  const res = await guard(async () => {
    const user = await editor();
    const db = await getDb();
    const id = String(form.get("id") ?? "");
    const row = await db.query.ibnCash.findFirst({ where: eq(schema.ibnCash.id, id) });
    if (!row) throw new UserError("Baris tidak ditemukan.");
    if (row.sourceKey && !row.sourceKey.startsWith("cf2026:") && !isTarikKey(row.sourceKey)) throw new UserError("Baris ini otomatis dari invoice / bahan baku IBN — ubah dari sumbernya.");
    const date = String(form.get("date") ?? "");
    if (!isDate(date)) throw new UserError("Isi tanggal.");
    const direction = String(form.get("direction")) === "masuk" ? "masuk" : "keluar";
    const akun = String(form.get("akun") ?? "");
    if (akun && !isIbnAkun(akun)) throw new UserError("Akun tidak dikenal.");
    const item = String(form.get("item") ?? "").trim().slice(0, 300);
    if (!item) throw new UserError("Isi keterangan.");
    const total = Math.round(parseRupiah(String(form.get("total") ?? "")));
    if (!(total > 0)) throw new UserError("Isi nilai.");
    if (isTarikKey(row.sourceKey)) {
      await writeIbnTarik(db, tarikPairId(row.sourceKey!), { date, total, item, party: String(form.get("party") ?? "").trim().slice(0, 160) || null, pic: String(form.get("pic") ?? "").trim() || null, note: String(form.get("note") ?? "").trim().slice(0, 300) || null, byId: user.id, byName: user.name });
      return {};
    }
    const guess = guessIbnService(`${item} ${String(form.get("party") ?? "")}`);
    const vehicleIn = String(form.get("vehicle") ?? "").trim(), kindIn = String(form.get("serviceKind") ?? "").trim(), repairerIn = String(form.get("repairer") ?? "").trim().slice(0, 120);
    const svc = akun === "5-203"
      ? { vehicle: (IBN_VEHICLES as readonly string[]).includes(vehicleIn) ? vehicleIn : guess.vehicle, serviceKind: kindIn in IBN_SERVICE_KIND_LABEL ? kindIn : guess.serviceKind, repairer: repairerIn || (form.has("repairer") ? null : guess.repairer) }
      : { vehicle: null, serviceKind: null, repairer: null };
    await db.update(schema.ibnCash).set({
      entryDate: date, direction, akun: akun || null, service: akun === "5-203", ...svc, item, total,
      party: String(form.get("party") ?? "").trim().slice(0, 160) || null,
      pic: String(form.get("pic") ?? "").trim() || null,
      note: String(form.get("note") ?? "").trim().slice(0, 300) || null,
      updatedByName: user.name, updatedAt: new Date(),
    }).where(eq(schema.ibnCash.id, id));
    return {};
  });
  if ("error" in res) return res;
  revalidatePath(PATH);
  redirect(back.startsWith(PATH) ? `${back}${back.includes("?") ? "&" : "?"}ok=ubah` : PATH);
}

export async function deleteIbnEntry(id: string): Promise<{ ok?: string; error?: string }> {
  const res = await guard(async () => {
    await editor();
    const db = await getDb();
    const row = await db.query.ibnCash.findFirst({ where: eq(schema.ibnCash.id, id) });
    if (!row) return { ok: "Sudah terhapus." };
    if (isTarikKey(row.sourceKey)) { await deleteIbnTarik(db, tarikPairId(row.sourceKey!)); return { ok: "Tarik tunai dihapus (rekening & kas)." }; }
    if (row.sourceKey && !row.sourceKey.startsWith("cf2026:")) throw new UserError("Baris ini otomatis dari invoice / bahan baku IBN — hapus dari sumbernya.");
    await db.delete(schema.ibnCash).where(eq(schema.ibnCash.id, id));
    return { ok: "Transaksi dihapus." };
  });
  revalidatePath(PATH);
  return res;
}
