// Invoice U-Ditch baru / ubah (?id=): PT. Istana Block · U-Ditch (IN-UD-…), terpisah dari keuangan IB.
import { UditchInvoiceEditor } from "@/components/erp/anak/UditchInvoiceEditor";

export const metadata = { title: "Invoice U-Ditch" };
export const dynamic = "force-dynamic";

export default async function InvoiceUditchBaru({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  return <UditchInvoiceEditor issuer="ud" id={(await searchParams).id} />;
}
