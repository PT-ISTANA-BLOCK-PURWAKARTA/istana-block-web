import { ShareButton } from "@/components/team/ShareButton";
import Link from "next/link";
import { approveStrengthTest, deleteStrengthTest, requestStrengthRevision, setStrengthRnd, signStrengthAsLeader } from "@/app/operasional/actions/qc";
import { tglPanjang } from "@/lib/erp/util";
import { QC_SCOPE, qcCan, type StrengthTestRow } from "@/lib/ops/qc";
import type { QcScope } from "@/db/erp";
import { batchAverages } from "@/lib/ops/shared/strength";
import type { Role } from "@/lib/roles";
import { qnum } from "./labels";
import { QcActionButton } from "./QcActionButton";
import { QcExcelButton, type QcSheet } from "./QcExcel";
import { RangeBar } from "./RangeBar";
import { StrengthPrintLink } from "./StrengthPrintLink";
import "./qc.css";

const round2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);

function excelSheet(tests: StrengthTestRow[]): QcSheet {
  return {
    name: "Uji Kuat Tekan",
    columns: [
      { key: "report", header: "Tanggal laporan", width: 14 }, { key: "company", header: "Nama perusahaan", width: 24 }, { key: "grade", header: "Mutu beton", width: 10 }, { key: "kind", header: "Jenis", width: 10 },
      { key: "no", header: "No", width: 5 }, { key: "sample", header: "Benda uji", width: 24 }, { key: "batch", header: "Batch", width: 12 }, { key: "made", header: "Tanggal pembuatan", width: 14 },
      { key: "tested", header: "Tanggal ditest", width: 14 }, { key: "age", header: "Umur (hari)", width: 10 }, { key: "weight", header: "Berat (kg)", width: 10 },
      { key: "area", header: "Luas bidang (cm²)", width: 14 }, { key: "load", header: "Tekanan maks (kN)", width: 14 }, { key: "strength", header: "Kekuatan (kg/cm²)", width: 15 },
      { key: "target", header: "Target umur (kg/cm²)", width: 16 }, { key: "result", header: "Hasil", width: 16 }, { key: "lab", header: "Diperiksa lab", width: 18 }, { key: "leader", header: "Mengetahui pimpinan", width: 18 },
    ],
    rows: tests.flatMap((t) =>
      t.samples.map((s, i) => ({
        report: t.reportDate, company: t.companyName, grade: t.concreteGrade, kind: t.isRnd ? "R&D" : "Regular", no: i + 1, sample: s.sampleName, batch: s.batchCode ?? "", made: s.madeAt, tested: s.testedAt, age: s.ageDays,
        weight: s.weightKg, area: s.areaCm2, load: s.maxLoadKn, strength: round2(s.strength), target: round2(s.target),
        result: s.passed === null ? "" : s.passed ? "Memenuhi" : "Belum memenuhi", lab: t.labSignedByName ?? "", leader: t.leaderSignedByName ?? "",
      })),
    ),
  };
}

/** scope: paving (Team Leader Paving) / beton (QC Beton). rnd: menu uji R&D / percobaan. readOnly: hanya melihat pekerjaan bagian lain. */
export function UjiTekanTab({ me, from, to, now, tests, scope = "paving", readOnly = false, rnd = false, tab = "uji-tekan", rangeBase }: { me: { id: number; roles: readonly Role[] }; from: string; to: string; now: string; tests: StrengthTestRow[]; scope?: QcScope; readOnly?: boolean; rnd?: boolean; tab?: string; rangeBase?: string }) {
  const full = qcCan(me.roles, scope);
  const c = readOnly ? { input: false, approve: false, sign: false, editAny: false } : full;
  const base = QC_SCOPE[scope].base;
  const label = `${scope === "beton" ? "uji mutu beton" : "uji kuat tekan"}${rnd ? " R&D" : ""}`;
  return (
    <>
      <div className="qc-bar">
        <RangeBar tab={tab} from={from} to={to} now={now} base={rangeBase ?? base} />
        <div className="qc-tools no-print">
          <QcExcelButton fileName={`Uji-Kuat-Tekan${rnd ? "-RnD" : ""}_${from}_sd_${to}.xlsx`} sheets={[excelSheet(tests)]} dateKeys={["report", "made", "tested"]} />
          {c.input && <Link href={`${base}/uji-tekan/baru${rnd ? "?rnd=1" : ""}`} className="btn btn-primary btn-sm">+ Laporan uji {rnd ? "R&D" : "tekan"}{scope === "beton" ? " beton" : ""}</Link>}
        </div>
      </div>

      {rnd && <p className="small muted" style={{ marginBottom: 10 }}>Uji percobaan: tetap tercatat di F-IB-04, tetapi tidak dihitung di rekap, jadwal uji bulanan, dan Sasaran Mutu.</p>}
      {tests.length === 0 && <div className="admin-card muted">Belum ada laporan {label} pada periode ini.</div>}
      <div className="qc-tests">
        {tests.map((t) => {
          const passed = t.samples.filter((s) => s.passed === true).length;
          const failed = t.samples.filter((s) => s.passed === false).length;
          const batches = batchAverages(t.concreteGrade, t.samples);
          const canEdit = c.input && t.reviewStatus !== "disetujui" && (c.editAny || t.createdBy === me.id);
          return (
            <article className="admin-card qc-test" key={t.id}>
              <div className="qc-test-head">
                <div>
                  <div className="qc-eyebrow">{tglPanjang(t.reportDate)} · {t.concreteGrade}{t.isRnd && <> <span className="badge badge-warn">R&amp;D · luar sasaran mutu</span></>}</div>
                  <h3>{t.companyName || "Uji internal"}</h3>
                  <div className="small muted">Oleh {t.createdByName ?? "-"}</div>
                </div>
                <div className="qc-row-actions">
                  {passed > 0 && <span className="badge badge-on">{passed} memenuhi</span>}
                  {failed > 0 && <span className="badge badge-danger">{failed} belum</span>}
                </div>
              </div>
              <div className="admin-table" style={{ border: 0 }}>
                <table className="compact">
                  <thead><tr><th>Benda uji</th><th>Umur</th><th className="num">kN</th><th className="num">kg/cm²</th><th className="num">Target</th></tr></thead>
                  <tbody>
                    {t.samples.map((s) => (
                      <tr key={s.id}>
                        <td>
                          {s.sampleName}
                          {s.batchCode && <span className="small muted"> · {s.batchCode}</span>}
                        </td>
                        <td>{s.ageDays ?? "-"} hr</td>
                        <td className="num">{qnum(s.maxLoadKn) || "-"}</td>
                        <td className={`num ${s.passed === null ? "" : s.passed ? "text-sukses" : "text-bahaya"}`}><b>{qnum(s.strength) || "-"}</b></td>
                        <td className="num muted">{qnum(s.target) || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {batches.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {batches.map((b, idx) => (
                    <span key={idx} className={`badge ${b.passed === null ? "badge-info" : b.passed ? "badge-on" : "badge-danger"}`}>
                      Rata-rata {b.batch || b.name} ({b.count}x, {b.ageDays ?? "-"} hr): {qnum(b.strength) || "-"} kg/cm²
                    </span>
                  ))}
                </div>
              )}
              <div className="small">
                {t.reviewStatus === "disetujui" && <div className="qc-ok">✓ Diperiksa Lab: {t.labSignedByName ?? ""}</div>}
                {t.reviewStatus === "revisi" && <div className="qc-revise"><b>Perlu revisi</b>{t.reviewNote ? `: ${t.reviewNote}` : ""}</div>}
                {t.reviewStatus === "menunggu" && <div className="qc-wait">⏳ Menunggu ACC</div>}
                {t.reviewStatus === "disetujui" && (t.leaderSignedByName ? <div className="qc-ok">✓ Mengetahui Pimpinan: {t.leaderSignedByName}</div> : <div className="qc-wait">⏳ Menunggu tanda tangan Pimpinan</div>)}
              </div>
              <div className="qc-row-actions">
                <StrengthPrintLink test={{ id: t.id, reportDate: t.reportDate, companyName: t.companyName, address: t.address, concreteGrade: t.concreteGrade, addressedTo: t.addressedTo, composition: t.composition, notes: t.notes, isRnd: t.isRnd, labSignedByName: t.labSignedByName, leaderSignedByName: t.leaderSignedByName, samples: t.samples }} />
                <ShareButton href={`/operasional/cetak/qc/uji-tekan/${t.id}`} />
                {c.approve && t.reviewStatus !== "disetujui" && <QcActionButton className="btn btn-blue btn-sm" label="ACC (Diperiksa Lab)" action={approveStrengthTest.bind(null, t.id)} />}
                {c.approve && t.reviewStatus === "menunggu" && <QcActionButton label="Revisi" promptText="Catatan revisi untuk QC (apa yang harus diperbaiki?)" promptRequired action={requestStrengthRevision.bind(null, t.id)} />}
                {c.sign && t.reviewStatus === "disetujui" && !t.leaderSignedAt && <QcActionButton className="btn btn-blue btn-sm" label="TTD Pimpinan" confirmText="Tanda tangani laporan ini sebagai Mengetahui Pimpinan?" action={signStrengthAsLeader.bind(null, t.id)} />}
                {canEdit && <Link href={`${base}/uji-tekan/${t.id}/ubah`} className="btn btn-ghost btn-sm">Ubah</Link>}
                {c.input && !canEdit && <QcActionButton label={t.isRnd ? "Pindah ke Regular" : "Pindah ke R&D"} confirmText={t.isRnd ? "Pindahkan ke Regular? Uji ini akan dihitung lagi di Sasaran Mutu." : "Pindahkan ke R&D / percobaan? Tidak dihitung di Sasaran Mutu; hasil uji & tanda tangan tidak berubah."} action={setStrengthRnd.bind(null, t.id, !t.isRnd)} />}
                {canEdit && <QcActionButton className="link-btn" label="Hapus" confirmText="Hapus laporan ini?" action={deleteStrengthTest.bind(null, t.id)} />}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
