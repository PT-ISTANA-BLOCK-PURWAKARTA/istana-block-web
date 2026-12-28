import "server-only";
import { and, desc, eq, notInArray, sql, type SQLWrapper } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { canViewForm, todayWib } from "@/lib/ops/iso-core";
import { FORM_BY_CODE, ISO_FORMS, type IsoCode } from "@/lib/ops/shared/isoForms";
import { can, canOpen, type Role } from "@/lib/roles";
import { cardRef, type CardView, type DocItem, type DocType } from "./core";

const { orders: O, deliveries: D, contacts: C, salesInvoices: I, strengthTests: S } = schema;
const MAX = 20;
const dmy = (d: string) => d.split("-").reverse().join("/");
const status = (s: string) => s.replace(/_/g, " ");
/** Invoice U-Ditch & angkutan milik Anak Perusahaan: tidak lewat Keuangan. */
const OTHER_ISSUERS = ["ud", "eib"];

/** Siapa yang boleh membuka dokumennya — sama dengan penjaga halaman tujuan. */
const allowed: Record<DocType, (roles: readonly Role[], id?: string) => boolean> = {
  uji: (r) => can(r, "qc") || can(r, "qc_beton") || can(r, "setujui_qc") || can(r, "ttd_pimpinan"),
  invoice: (r) => canOpen(r, "keuangan"),
  form: (r, id) => can(r, "iso") && (!id || canViewForm(r, id as IsoCode)),
  pesanan: (r) => can(r, "lihat_ops"),
  pengiriman: (r) => can(r, "lihat_ops"),
};
const LOCKED: Record<DocType, string> = { uji: "Uji kuat tekan", invoice: "Invoice", form: "Form ISO", pesanan: "Pesanan (PO)", pengiriman: "Surat jalan" };

const has = (q: string, ...cols: SQLWrapper[]) => (q ? sql`(${sql.join(cols.map((c) => sql`instr(lower(coalesce(${c}, '')), ${q}) > 0`), sql` or `)})` : undefined);

async function rows(type: Exclude<DocType, "form">, where: { id?: string; q?: string }): Promise<DocItem[]> {
  const db = await getDb();
  const q = where.q ?? "";
  if (type === "uji") {
    const list = await db.select({ id: S.id, grade: S.concreteGrade, date: S.reportDate, to: S.addressedTo, scope: S.scope, review: S.reviewStatus }).from(S)
      .where(where.id ? eq(S.id, where.id) : has(q, S.concreteGrade, S.addressedTo, S.reportDate, S.scope)).orderBy(desc(S.reportDate), desc(S.createdAt)).limit(MAX);
    return list.map((r) => ({ href: `/operasional/cetak/qc/uji-tekan/${r.id}`, title: `Uji kuat tekan ${r.grade}`, note: [r.scope === "beton" ? "Beton" : "Paving", dmy(r.date), r.to, status(r.review)].filter(Boolean).join(" · ") }));
  }
  if (type === "invoice") {
    const list = await db.select({ id: I.id, number: I.number, customer: I.customerName, date: I.invoiceDate }).from(I)
      .where(and(notInArray(I.issuer, OTHER_ISSUERS), where.id ? eq(I.id, where.id) : has(q, I.number, I.customerName))).orderBy(desc(I.invoiceDate)).limit(MAX);
    return list.map((r) => ({ href: `/akuntansi/dokumen/invoice/${r.id}`, title: `Invoice ${r.number}`, note: `${r.customer} · ${r.date.toLocaleDateString("en-GB", { timeZone: "Asia/Jakarta" })}` }));
  }
  if (type === "pesanan") {
    const list = await db.select({ id: O.id, number: O.number, status: O.status, date: O.date, customer: C.name }).from(O).leftJoin(C, eq(C.id, O.contactId))
      .where(where.id ? eq(O.id, where.id) : has(q, O.number, O.customerRef, O.project, C.name)).orderBy(desc(O.date)).limit(MAX);
    return list.map((r) => ({ href: `/operasional/pesanan/${r.id}`, title: `Pesanan ${r.number}`, note: [r.customer, dmy(r.date), status(r.status)].filter(Boolean).join(" · ") }));
  }
  const list = await db.select({ id: D.id, number: D.number, status: D.status, date: D.date, customer: C.name }).from(D).leftJoin(O, eq(O.id, D.orderId)).leftJoin(C, eq(C.id, O.contactId))
    .where(where.id ? eq(D.id, where.id) : has(q, D.number, C.name)).orderBy(desc(D.date)).limit(MAX);
  return list.map((r) => ({ href: `/operasional/pengiriman/${r.id}`, title: `Surat jalan ${r.number}`, note: [r.customer, dmy(r.date), status(r.status)].filter(Boolean).join(" · ") }));
}

/** Pilihan dokumen untuk dibagikan, sesuai hak akses pengirim. null = tidak boleh. Form ISO: periode bulan berjalan. */
export async function searchDocs(roles: readonly Role[], type: string, search: string): Promise<DocItem[] | null> {
  if (!(type in allowed) || !allowed[type as DocType](roles)) return null;
  const q = search.trim().toLowerCase();
  if (type !== "form") return rows(type as Exclude<DocType, "form">, { q });
  const to = todayWib(), from = `${to.slice(0, 7)}-01`;
  return ISO_FORMS.filter((f) => canViewForm(roles, f.code) && `${f.code} ${f.title} ${f.short}`.toLowerCase().includes(q))
    .map((f) => ({ href: `/operasional/rekap-iso?dari=${from}&sampai=${to}&tab=form&form=${f.code}`, title: `${f.code} ${f.short}`, note: `Periode ${dmy(from)} – ${dmy(to)}` }));
}

/** Kartu ringkas tautan dokumen menurut hak akses PEMBACA. Tanpa harga. */
export async function linkCard(roles: readonly Role[], href: string): Promise<CardView> {
  const ref = cardRef(href);
  if (!ref || (ref.type === "form" && !(ref.id in FORM_BY_CODE))) return null;
  // Halaman cetak invoice juga terbuka untuk Operasional (Faktur jual).
  const viaOps = ref.type === "invoice" && href.startsWith("/akuntansi/cetak/") && canOpen(roles, "operasional");
  if (!viaOps && !allowed[ref.type](roles, ref.id)) return { title: LOCKED[ref.type], lines: ["Akun Anda tidak punya akses ke dokumen ini."] };
  if (ref.type === "form") return { title: `${ref.id} ${FORM_BY_CODE[ref.id as IsoCode].short}`, lines: [`Periode ${dmy(ref.from!)} – ${dmy(ref.to!)}`] };
  const [d] = await rows(ref.type, { id: ref.id });
  return d ? { title: d.title, lines: [d.note] } : null;
}
