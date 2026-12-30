// Cetak satu baris form F-IB jadi satu lembar form: A5 landscape (selebar A4, setengah tinggi), sama dengan invoice & surat jalan (pemilik 30/12/2026).
import { notFound } from "next/navigation";
import { A5Fit } from "@/components/erp/A5Fit";
import { A5Page } from "@/components/erp/A5Page";
import { PrintButton } from "@/components/erp/PrintButton";
import { isoUrl } from "@/components/ops/iso/url";
import { getDb } from "@/db";
import { requirePerm } from "@/lib/auth";
import { canViewForm, getManualRecord, listIsoRows, manualRow, parseRange, todayWib, type IsoRow } from "@/lib/ops/iso-core";
import { FORM_BY_CODE, ISO_CODES, isSignColumn, type IsoCode, type IsoColumn } from "@/lib/ops/shared/isoForms";
import { cellText } from "@/lib/ops/shared/isoRecap";
import { ISO_NOTICE, revisionOf } from "@/lib/ops/shared/isoRevision";
import { can } from "@/lib/roles";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Cetak form ISO", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CetakFormIso({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ key?: string; no?: string; dari?: string; sampai?: string }> }) {
  const me = await requirePerm("iso");
  const code = (await params).code as IsoCode, sp = await searchParams;
  if (!ISO_CODES.includes(code) || !canViewForm(me.roles, code) || !sp.key) notFound();
  const form = FORM_BY_CODE[code], today = todayWib(), db = await getDb();
  const { range } = parseRange(sp.dari, sp.sampai, today);

  let row: IsoRow | undefined;
  if (sp.key.startsWith("rec:")) {
    const record = await getManualRecord(db, code, sp.key.slice(4));
    if (record) row = manualRow(record, today);
  } else {
    // Baris dari data aplikasi: dicari di periode yang sedang dibuka (per 300 baris).
    for (let offset: number | null = 0; offset !== null && !row; ) {
      const page: { rows: IsoRow[]; nextOffset: number | null } = await listIsoRows(db, { code, ...range, offset });
      row = page.rows.find((r) => r.key === sp.key);
      offset = page.nextOffset;
    }
  }
  if (!row) notFound();
  // Sama dengan daftar: orang lapangan hanya mencetak isiannya sendiri.
  const fieldOnly = !me.roles.includes("owner") && !me.roles.includes("operasional") && !can(me.roles, "laporan");
  if (fieldOnly && row.createdBy !== me.id && !(row.createdByName !== null && row.createdByName === me.name)) notFound();

  const site = await getSettings();
  const values = row.values, [rev, issued] = revisionOf(code), number = row.number ?? (/^\d{1,6}$/.test(sp.no ?? "") ? sp.no : "-");
  const fields = form.columns.filter((c) => !isSignColumn(c) && c.type !== "photos"), signs = form.columns.filter(isSignColumn);
  const photos = form.columns.filter((c) => c.type === "photos").flatMap((c) => cellText(c, values[c.key]).split(/\n+/)).map((k) => k.trim()).filter(Boolean).slice(0, 4);
  const wide = (c: IsoColumn) => cellText(c, values[c.key]).length > 48;
  // Isian pendek dua per baris, isian panjang selebar kertas.
  const lines: IsoColumn[][] = [];
  for (const c of fields) {
    const last = lines.at(-1);
    if (!wide(c) && last?.length === 1 && !wide(last[0])) last.push(c);
    else lines.push([c]);
  }
  const boxes = form.signs ? form.signs.map((b) => ({ label: b.title, name: (b.column && cellText(form.columns.find((c) => c.key === b.column)!, values[b.column])) || `(${b.names})` })) : signs.length ? signs.map((c) => ({ label: c.label, name: cellText(c, values[c.key]) })) : ["Dibuat (QC)", "Diperiksa (Manager)", "Disetujui (Pimpinan)"].map((label) => ({ label, name: "" }));
  const phones = [site.phone_office, site.phone || site.whatsapp].filter(Boolean).join(" · ");
  return (
    <div className="print-wrap a5">
      <A5Page /><A5Fit selector=".iso-page" />
      <div className="print-tools no-print">
        <a href={isoUrl({ range, tab: "form", code })} className="btn btn-ghost btn-sm">← Kembali</a>
        <PrintButton label="Cetak / simpan PDF" />
      </div>
      <article className="print-page sj-page iso-page">
        <header className="sj-kop">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-ib-mark.png" alt="" />
          <div><b>{site.legal_name || site.company_name || "PT. Istana Block Purwakarta"}</b>{site.address && <div>Office : {site.address}</div>}{phones && <div>Phone : {phones}</div>}</div>
        </header>
        <div className="sjtitle"><span>{form.title}</span><b>{code}</b></div>
        <p className="iso-meta">Rev. {rev} · Terbit {issued} · Klausul ISO 9001:2015: {form.clause} · Prosedur: {form.procedure} · <b>{form.numberLabel}: {number}</b></p>
        <table className="sj iso-fields">
          <colgroup><col style={{ width: "19%" }} /><col style={{ width: "31%" }} /><col style={{ width: "19%" }} /><col style={{ width: "31%" }} /></colgroup>
          <tbody>
            {lines.map((line) => (
              <tr key={line[0].key}>
                {line.map((c) => [<td key="k" className="k">{c.label}</td>, <td key="v" className="pre" colSpan={line.length === 1 ? 3 : 1}>{cellText(c, values[c.key])}</td>])}
              </tr>
            ))}
          </tbody>
        </table>
        {photos.length > 0 && (
          <div className="iso-photos">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photos.map((k) => <img key={k} src={`/operasional/berkas/${k}`} alt="Foto" />)}
          </div>
        )}
        <table className="sj signs2">
          <thead><tr>{boxes.map((b) => <th key={b.label} style={{ width: `${100 / boxes.length}%` }}>{b.label}</th>)}</tr></thead>
          <tbody><tr>{boxes.map((b) => <td key={b.label}>{b.name}</td>)}</tr></tbody>
        </table>
        <p className="iso-notice">{ISO_NOTICE}</p>
      </article>
    </div>
  );
}
