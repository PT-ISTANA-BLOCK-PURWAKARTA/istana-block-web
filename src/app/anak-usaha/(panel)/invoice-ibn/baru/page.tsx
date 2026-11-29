// Invoice IBN baru / ubah (?id=): CV. Istana Bangun Nusantara (IN-IBN-…), terpisah dari keuangan IB.
import { UditchInvoiceEditor } from "@/components/erp/anak/UditchInvoiceEditor";

export const metadata = { title: "Invoice IBN" };
export const dynamic = "force-dynamic";

export default async function InvoiceIbnBaru({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  return <UditchInvoiceEditor issuer="ibn" id={(await searchParams).id} />;
}
