"use client";

import { DocButtons } from "@/components/docs/DocButtons";
import type { Deliver } from "@/lib/styledExcel";
import { downloadWorkbook, type SheetColumn } from "@/lib/ops/excel";
import "./qc.css";

export type QcSheet = {
  name: string;
  title?: string;
  columns: SheetColumn[];
  rows: Record<string, unknown>[];
};

/** "YYYY-MM-DD" -> tanggal lokal (tengah malam) supaya sel Excel jatuh di hari yang sama. */
const localDate = (s: unknown) => {
  const m = typeof s === "string" ? s.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

/** Tombol "Excel": data disusun di server, berkasnya dibuat di browser (pustaka xlsx dimuat saat ditekan). */
export function QcExcelButton({ fileName, sheets, dateKeys = [], dateNF = "dd/mm/yyyy", empty = "Tidak ada data pada periode ini." }: { fileName: string; sheets: QcSheet[]; dateKeys?: string[]; dateNF?: string; empty?: string }) {

  async function run(deliver: Deliver) {
    const usable = sheets.filter((s) => s.rows.length);
    if (!usable.length) throw new Error(empty);
    await downloadWorkbook(
      fileName,
      usable.map((s) => ({ ...s, rows: s.rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, dateKeys.includes(k) ? localDate(v) ?? v : v]))) })),
      { dateNF, deliver },
    );
  }

  return <DocButtons run={run} className="qc-act" />;
}
