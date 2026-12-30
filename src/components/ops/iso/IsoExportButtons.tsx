"use client";

import { DocButtons } from "@/components/docs/DocButtons";
import { monthsInRange, type DayRange } from "@/lib/ops/shared/isoRecap";
import { FORM_BY_CODE, type IsoCode } from "@/lib/ops/shared/isoForms";
import type { Deliver } from "@/lib/styledExcel";
import { fetchAllRows, fetchOverview } from "./isoApi";
import { downloadAllForms, downloadFormFile, type ExportRow } from "./isoExcel";

/** Pratinjau & Excel semua form F-IB (data diambil bertahap dari server, dokumen dibuat di browser). */
export function ExportAllButton({ range, codes, printedBy }: { range: DayRange; codes: IsoCode[]; printedBy: string }) {
  async function run(deliver: Deliver, step: (text: string) => void) {
    step("Mengambil ringkasan…");
    const overview = await fetchOverview(range);
    const forms: { code: IsoCode; rows: ExportRow[] }[] = [];
    for (const code of codes) {
      step(`Mengambil ${code}…`);
      forms.push({ code, rows: await fetchAllRows(code, range) });
    }
    const months = monthsInRange(range);
    const monthly: { label: string; overview: Awaited<ReturnType<typeof fetchOverview>> }[] = [];
    if (months.length > 1 && months.length <= 12) {
      for (const month of months) {
        step(`Rekap ${month.label}…`);
        monthly.push({ label: month.label, overview: await fetchOverview(month) });
      }
    }
    step("Membuat dokumen…");
    await downloadAllForms({ overview, monthly, forms, meta: { ...range, printedBy, printedAt: new Date() } }, deliver);
  }
  return <DocButtons a5 run={run} previewLabel="Preview & cetak semua" excelLabel="Excel semua form" />;
}

/** Satu form; nama file & sheet sama dengan file form asli. */
export function ExportFormButton({ code, range, printedBy }: { code: IsoCode; range: DayRange; printedBy: string }) {
  return (
    <DocButtons
      a5
      previewLabel="Preview & cetak semua"
      excelLabel={`${code}.xlsx`}
      run={async (deliver) => downloadFormFile(FORM_BY_CODE[code], await fetchAllRows(code, range), { ...range, printedBy, printedAt: new Date() }, deliver)}
    />
  );
}
