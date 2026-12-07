// Invoice baru / ubah untuk bagian U-Ditch Anak Perusahaan: Invoice U-Ditch (PT. Istana Block · U-Ditch, IN-UD-…) dan
// Invoice IBN (CV. Istana Bangun Nusantara, IN-IBN-…, mis. bahan baku yang dibelanjakan IBN langsung ke tamu).
// Keduanya terpisah dari keuangan IB; penanda tangan bawaan PIC U-Ditch (Lina); rekening diisi dari invoice terakhir penerbit itu.
import { eq, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { SalesInvoiceForm } from "@/components/erp/SalesInvoiceForm";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { getDb, schema } from "@/db";
import { requireAnak } from "@/lib/auth";
import { invoiceNumber, issuerOf, UDITCH_BANK, wibDay, type InvoiceFormValue, type InvoiceLine } from "@/lib/erp/salesInvoice";
import { customerPicks, documentSigners, productNames, stockProducts } from "@/lib/erp/signers";
import { today } from "@/lib/erp/util";
import { can } from "@/lib/roles";

export type UditchIssuer = "ud" | "ibn";
export const UDITCH_INVOICE_PATH: Record<UditchIssuer, string> = { ud: "/anak-usaha/invoice-uditch", ibn: "/anak-usaha/invoice-ibn" };
export const UDITCH_INVOICE_TITLE: Record<UditchIssuer, string> = { ud: "Invoice U-Ditch", ibn: "Invoice IBN" };
export const UDITCH_INVOICE_COMPANY: Record<UditchIssuer, string> = { ud: "PT. Istana Block · U-Ditch", ibn: "CV. Istana Bangun Nusantara" };

export async function UditchInvoiceEditor({ issuer, id }: { issuer: UditchIssuer; id?: string }) {
  const user = await requireAnak("uditch", "keuangan");
  if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) notFound();
  const db = await getDb();
  const inv = id ? await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) }) : undefined;
  if (id && (!inv || inv.issuer !== issuer)) notFound();
  const prefix = `${issuerOf(issuer).prefix}%`;
  const [stockItems, customers] = await Promise.all([issuer === "ud" ? stockProducts(db) : Promise.resolve(undefined), customerPicks(db)]);
  const [signers, products, pic, m, last] = await Promise.all([
    documentSigners(db),
    productNames(db),
    db.get<{ id: number; name: string; signature_key: string | null }>(sql`select id, name, signature_key from users where roles like '%"uditch"%' order by id limit 1`),
    db.get<{ s: number }>(sql`select coalesce(max(seq), 0) s from ops_sales_invoices where issuer = ${issuer} and number like ${prefix}`),
    db.get<{ bank_name: string | null; bank_account: string | null }>(sql`select bank_name, bank_account from ops_sales_invoices where issuer = ${issuer} and coalesce(bank_account, '') <> '' order by created_at desc limit 1`),
  ]);
  const allSigners = pic && !signers.some((s) => s.id === pic.id) ? [{ id: pic.id, name: pic.name, title: "PIC U-Ditch", hasSignature: Boolean(pic.signature_key) }, ...signers] : signers;
  const initial: InvoiceFormValue = inv
    ? {
        id: inv.id, number: inv.number, issuer, invoiceDate: wibDay(inv.invoiceDate), quotationId: "", customerName: inv.customerName, customerAddress: inv.customerAddress ?? "", customerPhone: inv.customerPhone ?? "", poNumber: inv.poNumber ?? "",
        items: (inv.items as unknown as InvoiceLine[]).map((i) => ({ name: i.name, keterangan: i.keterangan ?? "", unit: i.unit, quantity: String(i.quantity ?? ""), price: String(i.price ?? ""), discount: i.discountAmount ? String(i.discountAmount) : i.discount ? String(i.discount) : "", discountMode: i.discountAmount ? "nominal" as const : "persen" as const })),
        discountValue: inv.discountAmount ? String(inv.discountAmount) : inv.discountPercent ? String(inv.discountPercent) : "", discountMode: inv.discountAmount ? "nominal" : "persen",
        ppnPercent: inv.ppnPercent ? String(inv.ppnPercent) : "", dpMode: inv.downPaymentAmount ? "nominal" : inv.downPaymentPercent ? "persen" : "none",
        downPaymentPercent: inv.downPaymentPercent ? String(inv.downPaymentPercent) : "", downPaymentAmount: inv.downPaymentAmount ? String(inv.downPaymentAmount) : "",
        note: inv.note ?? "", bankName: inv.bankName ?? "", bankAccount: inv.bankAccount ?? "", signerId: inv.signerId ? String(inv.signerId) : "", signerName: inv.signerName ?? "",
      }
    : {
        number: "", issuer, invoiceDate: today(), quotationId: "", customerName: "", customerAddress: "", customerPhone: "", poNumber: "",
        items: [{ name: "", unit: issuer === "ibn" ? "m³" : "pcs", quantity: "", price: "" }],
        ppnPercent: "", dpMode: "none", downPaymentPercent: "", downPaymentAmount: "", note: "",
        bankName: last?.bank_name ?? UDITCH_BANK.name, bankAccount: last?.bank_account ?? UDITCH_BANK.account, signerId: pic ? String(pic.id) : "", signerName: pic?.name ?? "",
      };
  const base = UDITCH_INVOICE_PATH[issuer];
  const income = issuer === "ibn" ? "M04 Penjualan Aset, Material & Jasa" : "M03 Penjualan U-Ditch";
  return (
    <ZahirPage
      title={inv ? `Ubah ${inv.number}` : `${UDITCH_INVOICE_TITLE[issuer]} baru`}
      sub={`${UDITCH_INVOICE_COMPANY[issuer]} · ${issuerOf(issuer).prefix}… · terpisah dari keuangan IB · pembayaran masuk saldo Lina (${income})`}
      hub={inv ? `${base}/${inv.id}` : base}
    >
      <SalesInvoiceForm initial={initial} signers={allSigners} products={products} nextNumber={{ [issuer]: invoiceNumber(Number(m?.s ?? 0) + 1, issuer) }} issuers={[{ key: issuer, label: UDITCH_INVOICE_COMPANY[issuer] }]} stockItems={stockItems} customers={customers} />
    </ZahirPage>
  );
}
