import { AdjustmentList } from "@/components/erp/stock/Adjustments";

export const metadata = { title: "Penyesuaian stok" };

export default async function Penyesuaian({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  return <AdjustmentList area="operasional" ok={(await searchParams).ok} />;
}
