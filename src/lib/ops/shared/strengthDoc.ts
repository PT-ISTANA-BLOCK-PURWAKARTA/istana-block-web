import { batchAverages, standardTable, STANDARD_AREA_CM2 } from "./strength";
import type { StrengthTestRow } from "../qc";
import type { Cell, Column } from "@/lib/styledExcel";

/** Laporan tanpa berkas tanda tangan: cukup untuk menyusun Excel di browser. */
export type StrengthDoc = Pick<StrengthTestRow, "id" | "reportDate" | "companyName" | "address" | "concreteGrade" | "addressedTo" | "composition" | "notes" | "isRnd" | "labSignedByName" | "leaderSignedByName" | "samples">;

const dmy = (day: string) => `${day.slice(8, 10)}-${day.slice(5, 7)}-${day.slice(0, 4)}`;
const excelDay = (day: string | null) => (day ? new Date(`${day.slice(0, 10)}T00:00:00Z`) : null);
const two = (value: number | null, bold = false): Cell => (value === null ? null : { value: Math.round(value * 100) / 100, numFmt: "#,##0.00", bold });
const verdict = (passed: boolean | null): Cell => (passed === null ? "-" : { value: passed ? "MEMENUHI" : "BELUM", bold: true, color: passed ? "FF0A6B3A" : "FFB42318" });

/** Judul pop-up & nama berkas, sama dengan app kirim: "Uji Kuat Tekan 29-12-2026 Nama Perusahaan". */
export const strengthTitle = (test: Pick<StrengthDoc, "reportDate" | "companyName">) => `Uji Kuat Tekan ${dmy(test.reportDate)} ${test.companyName ?? ""}`.trim();

export type DocTable = { columns: Column[]; rows: Cell[][] };

/** Isi tabel Excel satu laporan. Kolom TARGET UMUR & HASIL hanya bila `detail` (centang "Rincian"), seperti di dokumen cetak. */
export function strengthTables(test: StrengthDoc, detail: boolean): { samples: DocTable; averages: DocTable; standard: DocTable } {
  const extra: Column[] = detail ? [{ header: "TARGET UMUR (kg/cm²)", width: 12 }, { header: "HASIL", width: 12, align: "center" }] : [];
  const batches = batchAverages(test.concreteGrade, test.samples);
  const area = test.samples.find((s) => s.areaCm2)?.areaCm2 ?? STANDARD_AREA_CM2;
  return {
    samples: {
      columns: [
        { header: "NO", width: 5, align: "center" }, { header: "BENDA UJI", width: 24 }, { header: "BATCH", width: 18 }, { header: "TGL PEMBUATAN", width: 13 }, { header: "TGL DITEST", width: 12 }, { header: "UMUR (HARI)", width: 8, align: "center" },
        { header: "BERAT (KG)", width: 9 }, { header: "LUAS BIDANG (cm²)", width: 11 }, { header: "TEKANAN MAKS (kN)", width: 12 }, { header: "KEKUATAN (kg/cm²)", width: 12 }, ...extra,
      ],
      rows: test.samples.map((s, i) => [
        i + 1, s.sampleName, s.batchCode ?? "", excelDay(s.madeAt), excelDay(s.testedAt), s.ageDays, s.weightKg, s.areaCm2, s.maxLoadKn, two(s.strength, true),
        ...(detail ? [two(s.target), verdict(s.passed)] : []),
      ]),
    },
    averages: {
      columns: [{ header: "NO", align: "center" }, { header: "BATCH / BENDA UJI" }, { header: "JUMLAH SAMPEL", align: "center" }, { header: "TGL DITEST" }, { header: "UMUR (HARI)", align: "center" }, { header: "TEKANAN RATA² (kN)", width: 12 }, { header: "KEKUATAN RATA² (kg/cm²)", width: 12 }, ...extra],
      rows: batches.map((b, i) => [
        i + 1, b.batch || b.name, b.count, excelDay((b.testedAt as string | null | undefined) ?? null), b.ageDays, two(b.maxLoadKn), two(b.strength, true),
        ...(detail ? [two(b.target), verdict(b.passed)] : []),
      ]),
    },
    standard: {
      columns: [{ header: "NO", align: "center" }, { header: "UMUR" }, { header: "TEKANAN MAKS (kN)" }, { header: "KEKUATAN (kg/cm²)" }],
      rows: standardTable(test.concreteGrade, area).map((r, i) => [i + 1, `${r.days} HARI`, two(r.maxLoadKn), two(r.strength)]),
    },
  };
}
