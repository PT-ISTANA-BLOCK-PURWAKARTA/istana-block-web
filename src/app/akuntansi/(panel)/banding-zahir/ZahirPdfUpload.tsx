"use client";

// Unggah PDF laporan Zahir → dibaca di peramban (pdf.js dari /vendor, tidak ikut bundel) → pratinjau → Bandingkan.
import { useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { itemsToLines, parseZahirReport, type ZahirReport } from "@/lib/erp/zahirPdf";
import { saveCompare } from "./actions";

const PDFJS = "/vendor/pdf-4.10.38.min.mjs";
const WORKER = "/vendor/pdf-4.10.38.worker.min.mjs";
type PdfJs = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (src: { data: Uint8Array }) => { promise: Promise<{ numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: { str: string; transform: number[]; width: number }[] }> }> }> };
};
const KIND: Record<string, string> = { piutang: "Piutang per faktur", hutang: "Hutang per faktur", akun: "Saldo per akun" };
const rp = (v: number) => `Rp${Math.round(v).toLocaleString("id-ID")}`;

async function readPdf(file: File): Promise<string[]> {
  const pdfjs: PdfJs = await import(/* webpackIgnore: true */ new URL(PDFJS, window.location.origin).href);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(WORKER, window.location.origin).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const lines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    lines.push(...itemsToLines(tc.items.map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width }))));
  }
  return lines;
}

export function ZahirPdfUpload() {
  const [report, setReport] = useState<ZahirReport | null>(null);
  const [fileName, setFileName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const total = report ? (report.kind === "akun" ? report.rows.reduce((s, r) => s + r.balance, 0) : report.rows.reduce((s, r) => s + r.open, 0)) : 0;
  return (
    <ActionForm action={saveCompare} className="stack" style={{ gap: 12 }}>
      <div className="field">
        <label htmlFor="zh-pdf">PDF laporan Zahir</label>
        <input id="zh-pdf" type="file" accept="application/pdf,.pdf" onChange={async (e) => {
          const f = e.target.files?.[0];
          setReport(null); setErr("");
          if (!f) return;
          setFileName(f.name); setBusy(true);
          try {
            const r = parseZahirReport(await readPdf(f));
            if (!r) throw new Error("Jenis laporan tidak dikenali. Gunakan PDF Zahir: Piutang Usaha Per Pelanggan - Rincian, Hutang Usaha Per Pemasok - Rincian, atau Neraca Saldo.");
            if (!r.rows.length) throw new Error("Laporan dikenali, tetapi tidak ada baris angka yang terbaca. Pastikan PDF berisi teks (bukan hasil scan).");
            setReport(r);
          } catch (x) { setErr(x instanceof Error ? x.message : "PDF tidak bisa dibaca."); }
          finally { setBusy(false); }
        }} />
        <p className="small muted" style={{ margin: "4px 0 0" }}>Di Zahir: buka laporan → Cetak / Export → PDF. Didukung: Piutang Usaha Per Pelanggan - Rincian, Hutang Usaha Per Pemasok - Rincian, Neraca Saldo.</p>
      </div>
      {busy && <p className="small">Membaca PDF…</p>}
      {err && <p className="small" style={{ color: "#b42318", margin: 0 }}>{err}</p>}
      {report && (
        <>
          <input type="hidden" name="report" value={JSON.stringify(report)} />
          <input type="hidden" name="fileName" value={fileName} />
          <div className="admin-card" style={{ padding: 12 }}>
            <b>{report.title}</b> · {KIND[report.kind]} · {report.rows.length.toLocaleString("id-ID")} baris · total {rp(total)}
          </div>
          <div className="field" style={{ maxWidth: 240 }}>
            <label htmlFor="zh-date">Tanggal laporan (per)</label>
            <input id="zh-date" type="date" name="asOf" defaultValue={report.asOf ?? ""} required />
          </div>
          <div><SubmitButton className="btn btn-primary btn-sm" pendingText="Membandingkan…">Bandingkan dengan data web</SubmitButton></div>
        </>
      )}
    </ActionForm>
  );
}
