// Hasil satu banding Zahir: ringkasan, daftar selisih (beda / hanya di Zahir / hanya di web / cocok) dan review per baris.
import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { PrintButton } from "@/components/erp/PrintButton";
import { BackLink, Kpis, PageHead } from "@/components/erp/ui";
import { getDb } from "@/db";
import { requireModule } from "@/lib/auth";
import { STATUS_LABEL, type CompareStatus } from "@/lib/erp/zahirCompare";
import { ReviewForm } from "../ReviewForm";

export const metadata = { title: "Hasil banding Zahir" };
export const dynamic = "force-dynamic";

type Item = { id: string; status: CompareStatus; key: string; label: string; party: string; zahir: number | null; web: number | null; diff: number; web_ref: string | null; web_link: string | null; review: string; note: string; reviewed_by_name: string | null };
const KIND: Record<string, string> = { piutang: "Piutang per faktur", hutang: "Hutang per faktur", akun: "Saldo per akun" };
const TONE: Record<CompareStatus, string> = { cocok: "badge-on", beda: "badge-warn", hanya_zahir: "badge-danger", hanya_web: "badge-danger" };
const REVIEW: Record<string, [string, string]> = { belum: ["Belum dicek", "badge-off"], oke: ["Sudah dicek", "badge-on"], koreksi: ["Perlu koreksi", "badge-danger"] };
const rp = (v: number | null) => (v == null ? "—" : `Rp${v.toLocaleString("id-ID", { maximumFractionDigits: 2 })}`);
const tgl = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export default async function HasilBanding({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ status?: string; review?: string }> }) {
  await requireModule("keuangan");
  const { id } = await params;
  const sp = await searchParams;
  const db = await getDb();
  const run = await db.get<{ id: string; kind: string; title: string; as_of: string; file_name: string; zahir_total: number; web_total: number; created_by_name: string | null }>(sql`select * from zh_compare_runs where id = ${id}`);
  if (!run) notFound();
  const all = await db.all<Item>(sql`select * from zh_compare_items where run_id = ${id} order by sort`);
  const status = sp.status === "selisih" ? "selisih" : (sp.status && sp.status in STATUS_LABEL ? sp.status : "selisih");
  const list = all.filter((i) => (status === "semua" ? true : status === "selisih" ? i.status !== "cocok" : i.status === status) && (!sp.review || i.review === sp.review));
  const count = (s: CompareStatus) => all.filter((i) => i.status === s).length;
  const sum = (s: CompareStatus) => all.filter((i) => i.status === s).reduce((t, i) => t + i.diff, 0);
  const qs = (p: Record<string, string | undefined>) => { const u = new URLSearchParams(); for (const [k, v] of Object.entries({ status, review: sp.review, ...p })) if (v) u.set(k, v); return `?${u}`; };
  const tabs: [string, string, number][] = [["selisih", "Semua selisih", all.length - count("cocok")], ["beda", STATUS_LABEL.beda, count("beda")], ["hanya_zahir", STATUS_LABEL.hanya_zahir, count("hanya_zahir")], ["hanya_web", STATUS_LABEL.hanya_web, count("hanya_web")], ["cocok", STATUS_LABEL.cocok, count("cocok")], ["semua", "Semua baris", all.length]];
  return (
    <>
      <BackLink href="/akuntansi/banding-zahir">Banding Zahir</BackLink>
      <PageHead title={`Banding Zahir · ${KIND[run.kind] ?? run.kind}`} sub={`${run.title} per ${tgl(run.as_of)} · berkas ${run.file_name || "-"} · dibuat ${run.created_by_name ?? "-"}`}>
        <PrintButton label="Cetak / simpan PDF" />
      </PageHead>
      <Kpis items={[
        { label: "Total Zahir", value: rp(run.zahir_total) },
        { label: "Total web", value: rp(run.web_total) },
        { label: "Selisih (Zahir − web)", value: rp(Math.round((run.zahir_total - run.web_total) * 100) / 100), tone: Math.abs(run.zahir_total - run.web_total) > 1 ? "warn" : "ok" },
        { label: "Cocok", value: `${count("cocok")} baris`, tone: "ok" },
        { label: "Beda nilai", value: `${count("beda")} baris`, sub: rp(sum("beda")) },
        { label: "Hanya di Zahir / web", value: `${count("hanya_zahir")} / ${count("hanya_web")}`, sub: `${rp(sum("hanya_zahir"))} / ${rp(-sum("hanya_web"))}` },
      ]} />
      <nav className="zt-tabs no-print" style={{ margin: "14px 0" }}>{tabs.map(([k, l, n]) => <Link key={k} href={qs({ status: k })} aria-current={k === status ? "page" : undefined}>{l} ({n})</Link>)}</nav>
      <p className="small no-print">Review: {[["", "Semua"], ["belum", "Belum dicek"], ["koreksi", "Perlu koreksi"], ["oke", "Sudah dicek"]].map(([v, l]) => <Link key={v} href={qs({ review: v || undefined })} className={`btn btn-ghost btn-sm${(sp.review ?? "") === v ? " is-on" : ""}`} style={{ marginRight: 4 }}>{l}</Link>)}</p>
      <div className="admin-table">
        <table>
          <thead><tr><th>{run.kind === "akun" ? "Akun" : "Faktur Zahir"}</th><th>{run.kind === "akun" ? "Nama di web" : "Pelanggan / pemasok"}</th><th className="num">Zahir</th><th className="num">Web</th><th className="num">Selisih</th><th>Status</th><th>Review</th></tr></thead>
          <tbody>
            {list.map((i) => (
              <tr key={i.id}>
                <td>{i.label}{i.web_ref && i.web_link && <div className="small"><Link href={i.web_link} target="_blank">web: {i.web_ref}</Link></div>}</td>
                <td className="small">{i.party}</td>
                <td className="num">{rp(i.zahir)}</td>
                <td className="num">{rp(i.web)}</td>
                <td className="num"><b>{i.status === "cocok" ? "—" : rp(i.diff)}</b></td>
                <td><span className={`badge ${TONE[i.status]}`}>{STATUS_LABEL[i.status]}</span></td>
                <td style={{ minWidth: 300 }}>
                  <span className={`badge ${REVIEW[i.review]?.[1] ?? "badge-off"}`}>{REVIEW[i.review]?.[0] ?? i.review}</span>
                  {i.note && <span className="small"> · {i.note}</span>}
                  {i.reviewed_by_name && i.review !== "belum" && <span className="small muted"> ({i.reviewed_by_name})</span>}
                  {i.status !== "cocok" && <div style={{ marginTop: 4 }}><ReviewForm id={i.id} review={i.review} note={i.note} /></div>}
                </td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={7}>Tidak ada baris untuk filter ini.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="small muted">Cocok = selisih ≤ Rp1. Nomor faktur dicocokkan tanpa awalan (SJ/…) dan nol di depan, juga dengan nomor asli Zahir (ext_ref) dan no. faktur pemasok. Angka web dihitung per tanggal laporan.</p>
    </>
  );
}
