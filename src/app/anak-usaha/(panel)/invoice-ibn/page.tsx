// Invoice IBN (CV. Istana Bangun Nusantara, IN-IBN-…): menu sendiri di bagian IBN (dipisah dari U-Ditch 01/12/2026);
// pembayaran otomatis masuk Buku Kas IBN (akun 4-104 Penjualan Material & Bahan Baku).
import { AnakInvoiceDaftar } from "@/components/erp/AnakInvoiceDaftar";
import { requireAnak } from "@/lib/auth";
import { anakInvoiceRows } from "@/lib/erp/anakInvoices";
import { can } from "@/lib/roles";
import { UDITCH_PAYMENT_METHODS } from "@/lib/erp/salesInvoice";
import { today } from "@/lib/erp/util";

export const metadata = { title: "Invoice IBN" };
export const dynamic = "force-dynamic";

export default async function InvoiceIbn({ searchParams }: { searchParams: Promise<{ q?: string; from?: string; to?: string }> }) {
  const user = await requireAnak("uditch", "keuangan");
  const { rows, q, from, to } = await anakInvoiceRows("ibn", await searchParams);
  return (
    <AnakInvoiceDaftar
      key={`${q}|${from}|${to}`}
      title="Invoice IBN"
      path="/anak-usaha/invoice-ibn"
      hub="/anak-usaha/menu/ibn"
      infoLabel="Barang"
      rows={rows}
      q={q}
      from={from}
      to={to}
      methods={UDITCH_PAYMENT_METHODS}
      today={today()}
      canEdit={can(user.roles, "keuangan") || can(user.roles, "uditch")}
    />
  );
}
