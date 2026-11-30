// Invoice IBN (CV. Istana Bangun Nusantara, IN-IBN-…): satu menu dengan Invoice U-Ditch, terpisah dari keuangan IB; pembayaran
// otomatis masuk Operational U-Ditch (M04 Penjualan Material) sehingga saldo Lina (TF / Cash Lina) bertambah.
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
      title="Invoice IBN & U-Ditch"
      tabs={[{ label: "U-Ditch (IN-UD)", href: "/anak-usaha/invoice-uditch", active: false }, { label: "IBN (IN-IBN)", href: "/anak-usaha/invoice-ibn", active: true }]}
      path="/anak-usaha/invoice-ibn"
      hub="/anak-usaha/menu/uditch"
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
