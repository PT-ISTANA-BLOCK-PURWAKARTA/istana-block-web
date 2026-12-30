import { AdjustmentDetail } from "@/components/erp/stock/Adjustments";

export const metadata = { title: "Penyesuaian stok" };

export default async function PenyesuaianDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  return <AdjustmentDetail area="operasional" id={(await params).id} ok={(await searchParams).ok} />;
}
