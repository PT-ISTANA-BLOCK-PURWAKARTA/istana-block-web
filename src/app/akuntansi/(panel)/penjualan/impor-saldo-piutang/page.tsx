// Impor saldo awal piutang per faktur dari Zahir.
import { OpeningImportPage } from "@/components/erp/OpeningImportPage";

export const metadata = { title: "Impor Saldo Awal Piutang" };
export const dynamic = "force-dynamic";

export default function Page({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; from?: string; to?: string }> }) {
  return <OpeningImportPage kind="piutang" searchParams={searchParams} />;
}
