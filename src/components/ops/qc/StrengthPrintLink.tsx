"use client";

import { PrintLink } from "@/components/docs/PrintLink";
import { strengthTitle, type StrengthDoc } from "@/lib/ops/shared/strengthDoc";

/** "Preview & cetak" laporan uji kuat tekan: PDF, Excel, cetak, dan centang Rincian (sama dengan app kirim). */
export function StrengthPrintLink({ test }: { test: StrengthDoc }) {
  return (
    <PrintLink
      href={`/operasional/cetak/qc/uji-tekan/${test.id}`}
      title={strengthTitle(test)}
      toggle={{ label: "Rincian (target & hasil)", query: "rincian=1" }}
      excel={async (detail) => (await import("./strengthExcel")).downloadStrengthExcel(test, detail)}
    />
  );
}
