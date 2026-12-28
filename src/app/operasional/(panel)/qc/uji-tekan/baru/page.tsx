import { BackLink, PageHead } from "@/components/erp/ui";
import { DEFAULT_COMPOSITION } from "@/components/ops/qc/labels";
import { newStrength } from "@/components/ops/qc/strengthInit";
import { StrengthForm } from "@/components/ops/qc/StrengthForm";
import { requirePerm } from "@/lib/auth";
import { today } from "@/lib/erp/util";

export const metadata = { title: "Laporan uji kuat tekan" };

export default async function UjiTekanBaru({ searchParams }: { searchParams: Promise<{ rnd?: string }> }) {
  await requirePerm("qc");
  const isRnd = (await searchParams).rnd === "1";
  const back = `/operasional/qc?tab=${isRnd ? "uji-rnd" : "uji-tekan"}`;
  return (
    <>
      <BackLink href={back}>{isRnd ? "Uji tekan R&D" : "Uji tekan regular"}</BackLink>
      <PageHead title={isRnd ? "Buat laporan uji tekan R&D" : "Buat laporan uji kuat tekan"} />
      <StrengthForm initial={{ ...newStrength(today(), DEFAULT_COMPOSITION), isRnd }} back={back} />
    </>
  );
}
