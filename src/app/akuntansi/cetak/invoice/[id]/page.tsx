// Cetak invoice / faktur (A4 tegak) format FAKTUR Istana Block app lama: dua halaman UTAMA (biru) + COPY (abu), cap LUNAS otomatis.
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { InvoicePrintView } from "@/components/erp/InvoicePrintView";
import { getDb, schema } from "@/db";
import { requireAnyModule } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { can, canOpen } from "@/lib/roles";

export const metadata = { title: "Cetak invoice", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CetakInvoice({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ dari?: string; kertas?: string; kop?: string }> }) {
  const me = await requireAnyModule("keuangan", "operasional", "anak");
  const { id } = await params;
  const sp = await searchParams;
  // Kertas: setengah A4 (A5, bawaan) atau A4 penuh (?kertas=a4).
  const a4 = sp.kertas === "a4";
  // Tanpa kop surat (kosongan, mis. untuk kertas berkop): ?kop=0.
  const noKop = sp.kop === "0";
  const qs = (o: { kertas?: boolean; kop?: boolean }) => `?${new URLSearchParams({ ...(sp.dari ? { dari: sp.dari } : {}), ...((o.kertas ?? a4) ? { kertas: "a4" } : {}), ...((o.kop ?? !noKop) ? {} : { kop: "0" }) })}`;
  const db = await getDb();
  const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
  if (!inv) notFound();
  // Tiap perusahaan terpisah: U-Ditch (ud) hanya PIC U-Ditch, angkutan (eib) hanya PIC Kendaraan, invoice IB hanya Keuangan/Operasional.
  const boleh = can(me.roles, "keuangan") || ((inv.issuer === "ud" || inv.issuer === "ibn") ? can(me.roles, "uditch") : inv.issuer === "eib" ? can(me.roles, "ekspedisi") : canOpen(me.roles, "operasional") || can(me.roles, "jual"));
  if (!boleh) notFound();
  const [site, signer] = await Promise.all([getSettings(), inv.signerId ? db.query.users.findFirst({ where: eq(schema.users.id, inv.signerId) }) : undefined]);
  return <InvoicePrintView inv={inv} site={site} signer={signer} a4={a4} noKop={noKop} qs={qs} dari={sp.dari} />;
}
