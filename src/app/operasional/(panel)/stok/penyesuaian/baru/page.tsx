import { AdjustmentNew } from "@/components/erp/stock/Adjustments";

export const metadata = { title: "Penyesuaian stok baru" };

export default async function PenyesuaianBaru({ searchParams }: { searchParams: Promise<{ barang?: string; awal?: string }> }) {
  const sp = await searchParams;
  return <AdjustmentNew area="operasional" itemId={sp.barang} opening={sp.awal === "1"} />;
}
