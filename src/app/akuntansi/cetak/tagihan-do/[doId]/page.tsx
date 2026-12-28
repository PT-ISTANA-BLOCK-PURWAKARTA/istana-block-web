// Cetak tagihan DO toko / material (tempo): barang yang sudah diambil × harga DO, format faktur invoice (berkop / tanpa kop, A5 / A4).
// Pemilik 22/12/2026: "buat tombol do untuk cetak invoice / tagihan" — sama dengan tombol Cetak tagihan di app kirim.
import { notFound } from "next/navigation";
import { InvoicePrintView, type PrintableInvoice } from "@/components/erp/InvoicePrintView";
import { getDb } from "@/db";
import { requireModule } from "@/lib/auth";
import { getDeliveryOrder } from "@/lib/erp/deliveryOrders";
import { BANK_ACCOUNTS } from "@/lib/erp/quotation";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Cetak tagihan DO", robots: { index: false } };
export const dynamic = "force-dynamic";

const num = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });

export default async function CetakTagihanDo({ params, searchParams }: { params: Promise<{ doId: string }>; searchParams: Promise<{ kertas?: string; kop?: string }> }) {
  await requireModule("keuangan");
  const { doId } = await params;
  const sp = await searchParams;
  const a4 = sp.kertas === "a4";
  const noKop = sp.kop === "0";
  const qs = (o: { kertas?: boolean; kop?: boolean }) => `?${new URLSearchParams({ ...((o.kertas ?? a4) ? { kertas: "a4" } : {}), ...((o.kop ?? !noKop) ? {} : { kop: "0" }) })}`;
  const db = await getDb();
  const d = await getDeliveryOrder(db, doId);
  if (!d) notFound();
  const items = d.lines.filter((l) => l.taken > 0).map((l) => ({ name: l.name, unit: l.unit, quantity: l.taken, price: l.price || 0 }));
  const log = [...d.log].reverse().map((e) => `${e.date.split("-").reverse().join("/")} ${e.number}: ${e.lines.map((l) => `${num(l.qty)} ${l.unit} ${l.name}`).join(", ")}`);
  const now = new Date();
  const inv = {
    id: d.id, issuer: "ib", number: d.number, invoiceDate: now, customerName: d.customerName, customerAddress: d.address, customerPhone: d.customerPhone,
    poNumber: null, driverName: null, plate: null, route: null, items, ppnPercent: 0, downPaymentPercent: null, downPaymentAmount: null, discountPercent: null, discountAmount: null,
    note: [`Tagihan DO ${d.number} (${d.terms || "Tempo"}) — pengambilan barang:`, ...log].join("\n"),
    bankName: BANK_ACCOUNTS[0].name, bankAccount: BANK_ACCOUNTS[0].account, status: "belum", paidAt: null, paidAmount: null, payments: null, signerId: null, signerName: null,
  } as unknown as PrintableInvoice;
  const site = await getSettings();
  return <InvoicePrintView inv={inv} site={site} a4={a4} noKop={noKop} qs={qs} backHref={`/akuntansi/dokumen/invoice/do/${d.id}`} />;
}
