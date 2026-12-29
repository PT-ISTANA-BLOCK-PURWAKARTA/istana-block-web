"use client";

import { useState } from "react";
import type { Cell, Column } from "@/lib/styledExcel";
import { change, comparePeriod, METRICS, periodHistory, PERIODS, rangeText, waRate, type DayStat, type Total } from "@/lib/visitCompare";

const PCT = "0.0%";
const DELTA = '+0.0%;-0.0%;0.0%';

/** Unduh Excel berkop: perbandingan keempat periode, riwayat tiap periode, dan angka harian. */
export function SiteCompareDownload({ days, today }: { days: DayStat[]; today: string }) {
  const [state, setState] = useState("");

  const unduh = async () => {
    setState("busy");
    try {
      const X = await import("@/lib/styledExcel");
      const wb = await X.newWorkbook();
      const first = days[0].day;
      const since = `Data tercatat sejak ${rangeText(first, first)}`;

      const cmp: Cell[][] = PERIODS.flatMap(({ kind, title }) => {
        const { now, before, data, nowPartial } = comparePeriod(days, kind, today);
        const known = data === "ada" && !nowPartial;
        const note = data === "belum" ? "Belum ada pembanding" : known ? "" : "Data belum lengkap";
        const row = (label: string, a: number | null, b: number | null, numFmt: string, i: number): Cell[] => [
          i ? null : { value: title, bold: true }, i ? null : rangeText(now.from, now.to), i ? null : rangeText(before.from, before.to), label,
          { value: a, numFmt, bold: true }, data === "belum" ? null : { value: b, numFmt }, known && a !== null && b ? { value: change(a, b), numFmt: DELTA } : null, i ? null : note,
        ];
        return [...METRICS.map(([key, label], i) => row(label, now[key], before[key], "#,##0", i)), row("Klik WA per pengunjung", waRate(now), waRate(before), PCT, METRICS.length)];
      });
      const ws = X.addSheet(wb, "Perbandingan");
      const cols: Column[] = [{ header: "Periode", width: 12 }, { header: "Sekarang", width: 26 }, { header: "Pembanding", width: 26 }, { header: "Hitungan", width: 25 }, { header: "Sekarang", width: 12 }, { header: "Sebelumnya", width: 12 }, { header: "Beda", width: 11 }, { header: "Catatan", width: 23 }];
      const head = await X.addLetterhead(wb, ws, cols.length, "Perbandingan Pengunjung Situs", `istanablock.com · sampai ${rangeText(today, today)} · ${since}`);
      X.addTable(ws, head, cols, cmp);
      ws.pageSetup.printTitlesRow = `${head}:${head}`;

      const metricCols: Column[] = [...METRICS.map(([, label]) => ({ header: label, width: Math.max(13, label.length + 3), numFmt: "#,##0" })), { header: "Klik WA per pengunjung", width: 25, numFmt: PCT }];
      const values = (t: Omit<Total, "from" | "to">): Cell[] => [...METRICS.map(([key]) => t[key]), waRate(t)];
      for (const { kind, title, history } of PERIODS) {
        const s = X.addSheet(wb, title);
        const at = await X.addLetterhead(wb, s, metricCols.length + 1, `Pengunjung Situs ${title}`, since);
        X.addTable(s, at, [{ header: "Periode", width: 28 }, ...metricCols], periodHistory(days, kind, today, history).map((p) => [p.label, ...values(p)]));
      }
      const s = X.addSheet(wb, "Harian");
      const at = await X.addLetterhead(wb, s, metricCols.length + 1, "Pengunjung Situs Harian", since);
      X.addTable(s, at, [{ header: "Tanggal", width: 14, align: "center" }, ...metricCols], [...days].reverse().map((d) => [X.excelDay(d.day), ...values(d)]), { dateFormat: "dd/mm/yyyy" });
      s.pageSetup.printTitlesRow = `${at}:${at}`;
      await X.saveWorkbook(wb, `Perbandingan Pengunjung istanablock.com ${today}.xlsx`);
      setState("");
    } catch (e) {
      setState(e instanceof Error ? e.message : "Gagal membuat Excel.");
    }
  };

  return (
    <span className="sc-dl">
      {state && state !== "busy" && <span className="small text-bahaya" role="alert">{state}</span>}
      <button type="button" className="btn btn-ghost btn-sm" disabled={state === "busy"} onClick={unduh}>{state === "busy" ? "Menyiapkan…" : "Unduh Excel"}</button>
    </span>
  );
}
