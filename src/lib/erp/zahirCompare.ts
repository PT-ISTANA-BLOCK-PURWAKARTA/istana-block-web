import "server-only";
// Banding Zahir: bandingkan hasil urai PDF Zahir (lib/erp/zahirPdf.ts) dengan data istanablock.com per tanggal laporan.
//  - piutang / hutang: sisa per faktur (nomor Zahir dicocokkan dengan nomor / ext_ref faktur web, tanpa awalan & nol depan)
//  - akun: saldo per kode akun (neraca saldo web per tanggal yang sama)
// Hasil: daftar baris berstatus cocok / beda / hanya_zahir / hanya_web.
import { sql } from "drizzle-orm";
import { schema } from "@/db";
import { trialBalance } from "./reports";
import type { DB } from "./server";
import { refKey, type ZahirReport } from "./zahirPdf";

export type CompareStatus = "cocok" | "beda" | "hanya_zahir" | "hanya_web";
export type CompareItem = { status: CompareStatus; key: string; label: string; party: string; zahir: number | null; web: number | null; diff: number; webRef: string | null; webLink: string | null };
export const STATUS_LABEL: Record<CompareStatus, string> = { cocok: "Cocok", beda: "Beda nilai", hanya_zahir: "Hanya di Zahir", hanya_web: "Hanya di web" };
const TOL = 1; // selisih ≤ Rp1 dianggap cocok (pembulatan)

type OpenDoc = { id: string; number: string; refs: string[]; party: string; open: number };

async function openDocs(db: DB, kind: "piutang" | "hutang", asOf: string): Promise<OpenDoc[]> {
  const rows = kind === "piutang"
    ? await db.all<{ id: string; number: string; ext_ref: string | null; supplier_ref?: string | null; party: string; total: number; paid: number }>(sql`
        select i.id, i.number, i.ext_ref, c.name party, i.total,
          coalesce((select sum(a.amount) from fin_receipt_allocations a join fin_receipts r on r.id = a.receipt_id where a.invoice_id = i.id and r.date <= ${asOf}), 0)
          + coalesce((select sum(rt.total) from fin_returns rt where rt.invoice_id = i.id and rt.settlement = 'potong_tagihan' and rt.date <= ${asOf}), 0) paid
        from fin_invoices i join fin_contacts c on c.id = i.contact_id where i.date <= ${asOf} and i.void = 0`)
    : await db.all<{ id: string; number: string; ext_ref: string | null; supplier_ref?: string | null; party: string; total: number; paid: number }>(sql`
        select b.id, b.number, b.ext_ref, b.supplier_ref, c.name party, b.total,
          coalesce((select sum(a.amount) from fin_payment_allocations a join fin_payments p on p.id = a.payment_id where a.bill_id = b.id and p.date <= ${asOf}), 0)
          + coalesce((select sum(rt.total) from fin_returns rt where rt.bill_id = b.id and rt.settlement = 'potong_tagihan' and rt.date <= ${asOf}), 0) paid
        from fin_bills b join fin_contacts c on c.id = b.contact_id where b.date <= ${asOf} and b.void = 0`);
  return rows.map((r) => ({ id: r.id, number: r.number, refs: [r.number, r.ext_ref, r.supplier_ref].filter((v): v is string => Boolean(v)), party: r.party, open: Number(r.total) - Number(r.paid) })).filter((d) => Math.abs(d.open) > TOL);
}

export async function compareZahir(db: DB, report: ZahirReport): Promise<{ items: CompareItem[]; zahirTotal: number; webTotal: number }> {
  const asOf = report.asOf!;
  if (report.kind === "piutang" || report.kind === "hutang") {
    const web = await openDocs(db, report.kind, asOf);
    const link = (id: string) => (report.kind === "piutang" ? `/akuntansi/penjualan/${id}` : `/akuntansi/pembelian/${id}`);
    const byKey = new Map<string, OpenDoc[]>();
    for (const d of web) for (const k of new Set(d.refs.map(refKey))) byKey.set(k, [...(byKey.get(k) ?? []), d]);
    const used = new Set<string>();
    const items: CompareItem[] = [];
    for (const z of report.rows) {
      const cand = (byKey.get(refKey(z.ref)) ?? []).find((d) => !used.has(d.id));
      if (!cand) { items.push({ status: "hanya_zahir", key: `${z.tp} ${z.ref}`, label: `${z.tp} ${z.ref} · ${z.date}`, party: `${z.name} (${z.code})`, zahir: z.open, web: null, diff: z.open, webRef: null, webLink: null }); continue; }
      used.add(cand.id);
      const diff = Math.round((z.open - cand.open) * 100) / 100;
      items.push({ status: Math.abs(diff) <= TOL ? "cocok" : "beda", key: `${z.tp} ${z.ref}`, label: `${z.tp} ${z.ref} · ${z.date}`, party: `${z.name} (${z.code})`, zahir: z.open, web: cand.open, diff, webRef: cand.number, webLink: link(cand.id) });
    }
    for (const d of web.filter((w) => !used.has(w.id))) items.push({ status: "hanya_web", key: d.number, label: d.number, party: d.party, zahir: null, web: d.open, diff: -d.open, webRef: d.number, webLink: link(d.id) });
    return { items, zahirTotal: report.rows.reduce((s, r) => s + r.open, 0), webTotal: web.reduce((s, d) => s + d.open, 0) };
  }
  // Saldo akun: neraca saldo web per tanggal laporan, dicocokkan per kode akun.
  const accRows = report.kind === "akun" ? report.rows : [];
  const accounts = await db.select().from(schema.accounts);
  const tb = await trialBalance(db, accounts, asOf);
  const webBy = new Map(tb.rows.map((r) => [r.account.code, { name: r.account.name, net: r.debit - r.credit, normal: r.balance, id: r.account.id }]));
  const seen = new Set<string>();
  const items: CompareItem[] = [];
  for (const z of accRows) {
    const w = webBy.get(z.code);
    seen.add(z.code);
    const webVal = w ? (z.dk ? w.net : w.normal) : null;
    if (webVal == null) { items.push({ status: "hanya_zahir", key: z.code, label: `${z.code} ${z.name}`, party: "", zahir: z.balance, web: null, diff: z.balance, webRef: null, webLink: null }); continue; }
    const diff = Math.round((z.balance - webVal) * 100) / 100;
    items.push({ status: Math.abs(diff) <= TOL ? "cocok" : "beda", key: z.code, label: `${z.code} ${z.name}`, party: w!.name, zahir: z.balance, web: webVal, diff, webRef: z.code, webLink: `/akuntansi/laporan/buku-besar?akun=${w!.id}` });
  }
  for (const [code, w] of webBy) if (!seen.has(code) && Math.abs(w.normal) > TOL) items.push({ status: "hanya_web", key: code, label: `${code} ${w.name}`, party: "", zahir: null, web: w.normal, diff: -w.normal, webRef: code, webLink: `/akuntansi/laporan/buku-besar?akun=${w.id}` });
  return { items, zahirTotal: accRows.reduce((s, r) => s + r.balance, 0), webTotal: items.reduce((s, i) => s + (i.web ?? 0), 0) };
}
