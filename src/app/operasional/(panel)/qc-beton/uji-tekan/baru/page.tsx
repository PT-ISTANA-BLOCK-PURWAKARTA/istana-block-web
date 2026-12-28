import { BackLink, PageHead } from "@/components/erp/ui";
import { newStrength } from "@/components/ops/qc/strengthInit";
import { StrengthForm } from "@/components/ops/qc/StrengthForm";
import { DEFAULT_BETON_MATERIALS } from "@/components/ops/qc/BetonForms";
import { requirePerm } from "@/lib/auth";
import { today } from "@/lib/erp/util";

export const metadata = { title: "Laporan uji mutu beton" };

export default async function UjiBetonBaru({ searchParams }: { searchParams: Promise<{ rnd?: string }> }) {
  await requirePerm("qc_beton");
  const isRnd = (await searchParams).rnd === "1";
  const back = `/operasional/qc-beton?tab=${isRnd ? "uji-rnd" : "uji"}`;
  return (
    <>
      <BackLink href={back}>{isRnd ? "Uji beton R&D" : "Uji beton regular"}</BackLink>
      <PageHead title={isRnd ? "Buat laporan uji beton R&D" : "Buat laporan uji tekan beton"} sub="Uji mutu beton precast & genteng beton." />
      <StrengthForm initial={{ ...newStrength(today(), DEFAULT_BETON_MATERIALS), scope: "beton", isRnd }} back={back} />
    </>
  );
}
