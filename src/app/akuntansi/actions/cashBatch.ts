"use server";

// Kas IB · Input banyak transaksi sekaligus (gaya Zahir). Keputusan pemilik 29/11/2026: untuk IB tiap transaksi akunnya
// tunggal — satu baris = satu Kas Masuk (CR…) atau Kas Keluar (CD…) dengan satu akun kas/bank dan satu akun lawan,
// langsung direkam + dijurnal seperti form Kas biasa. Nomor melanjutkan nomor terakhir per jenis.
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireModuleWrite } from "@/lib/auth";
import { assertOpen, getFinSettings, guard, journalOps, loadAccounts, nextCashNumber, runBatch, UserError, type JLine } from "@/lib/erp/server";
import { isDate } from "@/lib/erp/util";

export type CashBatchRow = { kind: "masuk" | "keluar"; date: string; cashAccountId: string; accountId: string; amount: string; memo: string; contactId: string };

const rupiah = (s: string) => { const v = Number(String(s ?? "").replace(/[^\d,-]/g, "").replace(",", ".")); return Number.isFinite(v) ? Math.round(v) : 0; };

export async function saveCashBatch(rows: CashBatchRow[]): Promise<{ ok?: string; error?: string; numbers?: string[] }> {
  const me = await requireModuleWrite("keuangan");
  const res = await guard(async () => {
    const db = await getDb();
    const filled = (rows ?? []).filter((r) => r && (rupiah(r.amount) || r.memo?.trim() || r.accountId));
    if (!filled.length) throw new UserError("Isi minimal satu baris transaksi.");
    if (filled.length > 50) throw new UserError("Maksimal 50 baris sekali simpan.");
    const [fin, acc] = await Promise.all([getFinSettings(db), loadAccounts(db)]);
    const problems: string[] = [];
    const ok: { kind: "masuk" | "keluar"; date: string; cashId: string; accountId: string; amount: number; memo: string; contactId: string | null }[] = [];
    filled.forEach((r, i) => {
      const no = `Baris ${i + 1}`;
      const kind = r.kind === "masuk" ? "masuk" : "keluar";
      if (!isDate(r.date)) return problems.push(`${no}: isi tanggal.`);
      try { assertOpen(r.date, fin.lockDate, "Transaksi kas"); } catch (e) { return problems.push(`${no}: ${e instanceof Error ? e.message : "periode terkunci"}`); }
      const cash = acc.byId.get(r.cashAccountId);
      if (!cash || cash.group !== "kas_bank") return problems.push(`${no}: pilih akun kas/bank.`);
      const lawan = acc.byId.get(r.accountId);
      if (!lawan) return problems.push(`${no}: pilih akun ${kind === "masuk" ? "sumber pendapatan" : "biaya / tujuan"}.`);
      if (lawan.id === cash.id) return problems.push(`${no}: akun lawan tidak boleh sama dengan akun kas.`);
      const amount = rupiah(r.amount);
      if (!(amount > 0)) return problems.push(`${no}: isi jumlah.`);
      ok.push({ kind, date: r.date, cashId: cash.id, accountId: lawan.id, amount, memo: String(r.memo ?? "").trim().slice(0, 300), contactId: String(r.contactId ?? "") || null });
    });
    if (problems.length) throw new UserError(problems.slice(0, 6).join(" "));
    // Nomor berurutan per jenis mulai dari nomor berikutnya.
    const start = { masuk: await nextCashNumber(db, "masuk"), keluar: await nextCashNumber(db, "keluar") };
    const counter = { masuk: Number(start.masuk.slice(2)), keluar: Number(start.keluar.slice(2)) };
    const prefix = { masuk: start.masuk.slice(0, 2), keluar: start.keluar.slice(0, 2) };
    const numbers: string[] = [];
    const ops = [];
    for (const t of ok) {
      const number = `${prefix[t.kind]}${String(counter[t.kind]++).padStart(6, "0")}`;
      numbers.push(number);
      const id = crypto.randomUUID();
      const memo = t.memo || `Kas ${t.kind} ${number}`;
      const jl: JLine[] = t.kind === "masuk"
        ? [{ accountId: t.cashId, debit: t.amount, memo, contactId: t.contactId }, { accountId: t.accountId, credit: t.amount, memo, contactId: t.contactId }]
        : [{ accountId: t.accountId, debit: t.amount, memo, contactId: t.contactId }, { accountId: t.cashId, credit: t.amount, memo, contactId: t.contactId }];
      ops.push(
        db.insert(schema.cashTxns).values({ id, number, date: t.date, kind: t.kind, accountId: t.cashId, toAccountId: null, contactId: t.contactId, amount: t.amount, memo: t.memo, projectId: null, status: "rekam", createdBy: me.id }),
        db.insert(schema.cashLines).values({ cashId: id, sort: 0, accountId: t.accountId, amount: t.amount, memo: t.memo, projectId: null }),
        ...journalOps(db, { number, date: t.date, memo, source: "kas", sourceId: id, createdBy: me.id, lines: jl }),
      );
    }
    await runBatch(db, ops);
    return { ok: `${ok.length} transaksi direkam: ${numbers[0]}${numbers.length > 1 ? ` … ${numbers[numbers.length - 1]}` : ""}.`, numbers };
  });
  revalidatePath("/akuntansi/kas");
  return res;
}
