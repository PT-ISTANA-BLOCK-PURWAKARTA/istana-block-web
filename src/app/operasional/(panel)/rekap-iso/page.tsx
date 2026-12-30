import Link from "next/link";
import { Ok, PageHead } from "@/components/erp/ui";
import { DateField } from "@/components/ui";
import { FormsTab } from "@/components/ops/iso/FormsTab";
import { ExportAllButton } from "@/components/ops/iso/IsoExportButtons";
import { IsoRecordForm } from "@/components/ops/iso/IsoRecordForm";
import { CompleteIsoForm } from "@/components/ops/iso/CompleteIsoForm";
import { ObjectiveForm } from "@/components/ops/iso/ObjectiveForm";
import { ObjectivesTab } from "@/components/ops/iso/ObjectivesTab";
import { SummaryTab } from "@/components/ops/iso/SummaryTab";
import { sortRows } from "@/components/ops/iso/sortRows";
import { isoUrl, type IsoTab, type IsoView } from "@/components/ops/iso/url";
import { getDb } from "@/db";
import { canInputForm, getManualRecord, isoAccess, isoOverview, isoPresets, isoSuggestions, listIsoRows, objectiveMonth, parseRange, SUGGESTION_FORMS, todayWib, type IsoRow } from "@/lib/ops/iso";
import { FORM_BY_CODE, ISO_FORMS, type IsoCode, type IsoValues } from "@/lib/ops/shared/isoForms";
import { QUALITY_OBJECTIVES } from "@/lib/ops/shared/isoObjectives";
import { monthsInRange, rangeText } from "@/lib/ops/shared/isoRecap";
import { can } from "@/lib/roles";
import { TaskForm } from "@/components/ops/iso/TaskForm";
import { TasksPanel } from "@/components/ops/iso/TasksPanel";
import { wibTime } from "@/components/ops/calendar/common";
import { calendarPeople, getEvent } from "@/lib/ops/calendar";
import { canAssignAny, canManageTask } from "@/lib/ops/iso-core";
import { loadIsoTasks } from "@/lib/ops/iso-tasks";
import { MUST_FILL } from "@/lib/ops/shared/isoTasks";
import "./rekap-iso.css";

export const metadata = { title: "Rekap ISO" };

type SearchParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const TABS: { key: IsoTab; label: string }[] = [
  { key: "ringkasan", label: "Ringkasan" },
  { key: "sasaran", label: "Sasaran Mutu" },
  { key: "form", label: "Form F-IB" },
];

export default async function Halaman({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, canCustomers, canObjective, isOffice } = await isoAccess();
  const sp = await searchParams;
  const today = todayWib();
  const { range, error } = parseRange(one(sp.dari), one(sp.sampai), today);
  // Orang lapangan (mandor, QC, QC Beton): hanya tab Form, berisi isian yang mereka kerjakan sendiri.
  const fieldOnly = !isOffice && !can(user.roles, "laporan");
  const tab: IsoTab = fieldOnly ? "form" : one(sp.tab) === "sasaran" ? "sasaran" : one(sp.tab) === "form" ? "form" : "ringkasan";
  const forms = ISO_FORMS.filter((f) => f.code !== "F-IB-01" || canCustomers);
  const wanted = one(sp.form);
  const code: IsoCode = (forms.find((f) => f.code === wanted) ?? forms.find((f) => f.code === "F-IB-02") ?? forms[0]).code;
  const offset = tab === "form" ? Math.max(0, Math.floor(Number(one(sp.offset))) || 0) : 0;
  const view: IsoView = { range, tab, code, offset };
  const here = isoUrl(view);

  const db = await getDb();
  const [overview, allTasks] = await Promise.all([isoOverview(db, range), loadIsoTasks(db, today)]);
  const tasks = allTasks.filter((t) => forms.some((f) => f.code === t.code));

  // ---- tab Form F-IB
  let formsTab: React.ReactNode = null;
  let byFilter: React.ReactNode = null;
  if (tab === "form") {
    const form = FORM_BY_CODE[code];
    const canInput = canInputForm(user.roles, form);
    const supplementable = form.columns.some((c) => c.supplement);
    const page = await listIsoRows(db, { code, from: range.from, to: range.to, offset });
    const mine = (r: IsoRow) => r.createdBy === user.id || (r.createdByName !== null && r.createdByName === user.name);
    const workers = fieldOnly ? [] : [...new Set(page.rows.map((r) => r.createdByName).filter((n): n is string => Boolean(n)))].sort((a, b) => a.localeCompare(b, "id"));
    const by = workers.includes(one(sp.oleh) ?? "") ? (one(sp.oleh) as string) : "";
    page.rows = fieldOnly ? page.rows.filter(mine) : by ? page.rows.filter((r) => r.createdByName === by) : page.rows;
    byFilter = workers.length ? (
      <form className="filter-bar" method="get" style={{ marginBottom: 12 }}>
        <input type="hidden" name="tab" value="form" />
        <input type="hidden" name="form" value={code} />
        <input type="hidden" name="dari" value={range.from} />
        <input type="hidden" name="sampai" value={range.to} />
        <div className="field">
          <label htmlFor="iso-oleh">Dikerjakan oleh</label>
          <select id="iso-oleh" name="oleh" defaultValue={by}>
            <option value="">Semua</option>
            {workers.map((w) => <option key={w} value={w}>{w}</option>)}
          </select>
        </div>
        <button type="submit" className="btn btn-blue btn-sm">Filter</button>
        {by && <Link href={here} className="btn btn-ghost btn-sm">Hapus filter</Link>}
        <span className="small muted">Baris dari data aplikasi tanpa nama pengerja tidak muncul bila memilih nama.</span>
      </form>
    ) : null;
    const rows: IsoRow[] = sortRows(form, page.rows);
    const suggestions = canInput && SUGGESTION_FORMS.includes(code) ? await isoSuggestions(db, { code, from: range.from, to: range.to }) : [];

    const aksi = one(sp.aksi);
    let editor: React.ReactNode = null;
    if (aksi === "tugas" && canManageTask(user.roles, code)) {
      const task = tasks.find((t) => t.id === one(sp.id) && t.code === code);
      const event = task?.eventId ? await getEvent(db, user.id, task.eventId) : null;
      editor = <TaskForm key={`tugas-${task?.id ?? one(sp.judul) ?? ""}`} code={code} kinds={["pekerjaan"]} kind="pekerjaan" task={task} initial={{ judul: (one(sp.judul) ?? "").slice(0, 120), ...(event ? { jam: wibTime(event.startAt), jamSelesai: event.endAt ? wibTime(event.endAt) : "" } : {}) }} people={await calendarPeople(db)} today={today} back={here} cancel={here} />;
    } else if (aksi === "tambah" && form.manual && canInput) {
      const saran = suggestions.find((s) => s.from === one(sp.saran));
      editor = <IsoRecordForm key={`tambah-${saran?.from ?? ""}`} code={code} mode="tambah" initial={saran?.values ?? {}} from={saran?.from} userName={user.name} today={today} back={here} cancelHref={here} office={isOffice} />;
    } else if (aksi === "ubah" && form.manual && canInput) {
      const record = await getManualRecord(db, code, one(sp.id) ?? "");
      if (record) {
        const initial: IsoValues = { ...record.data };
        if (one(sp.selesai) === "1" && code === "F-IB-06") initial.terakhir = today;
        editor = <IsoRecordForm key={`ubah-${record.id}-${one(sp.selesai) ?? ""}`} code={code} mode="ubah" recordId={record.id} number={record.number} initial={initial} userName={user.name} today={today} back={here} cancelHref={here} office={isOffice} />;
      }
    } else if (aksi === "selesaikan" && canInput && (code === "F-IB-06" || code === "F-IB-14")) {
      const record = await getManualRecord(db, code, one(sp.id) ?? "");
      if (record) editor = <CompleteIsoForm code={code} recordId={record.id} values={record.data} today={today} back={here} />;
    } else if (aksi === "lengkapi" && canInput && supplementable) {
      const row = rows.find((r) => r.source === "app" && r.key === one(sp.key));
      if (row) editor = <IsoRecordForm key={`lengkapi-${row.key}`} code={code} mode="lengkapi" sourceKey={row.key} initial={row.values} userName={user.name} today={today} back={here} cancelHref={here} office={isOffice} />;
    }

    formsTab = (
      <>
      {byFilter}
      <FormsTab roles={user.roles}
        view={view} forms={forms} counts={overview.counts} form={form} rows={rows} nextOffset={page.nextOffset}
        canInput={canInput} isOffice={isOffice} userId={user.id} userName={user.name} today={today} suggestions={suggestions} tasks={tasks} editor={editor}
      />
      </>
    );
  }

  // ---- tab Sasaran Mutu
  let objectivesTab: React.ReactNode = null;
  if (tab === "sasaran") {
    const defaultMonth = range.to.slice(0, 7);
    let editor: React.ReactNode = null;
    const isi = Number(one(sp.isi));
    const objective = canObjective ? QUALITY_OBJECTIVES.find((o) => o.no === isi && (!o.auto || o.manualAchieved)) : undefined;
    if (objective) {
      const bulan = /^\d{4}-(0[1-9]|1[0-2])$/.test(one(sp.bulan) ?? "") ? (one(sp.bulan) as string) : defaultMonth;
      const current = (await objectiveMonth(db, bulan)).find((e) => e.no === objective.no);
      editor = (
        <ObjectiveForm
          key={`${objective.no}-${bulan}`} no={objective.no} text={objective.text} basis={objective.basis} targetLabel={objective.targetLabel} target={objective.target} pic={objective.pic}
          totalAuto={objective.manualAchieved === true} month={bulan} initial={{ total: current?.total ?? null, achieved: current?.achieved ?? null, note: current?.note ?? null }}
          back={here} cancelHref={here} keep={{ dari: range.from, sampai: range.to, tab: "sasaran", isi: String(objective.no) }}
        />
      );
    }
    objectivesTab = <ObjectivesTab overview={overview} range={range} canEdit={canObjective} defaultMonth={defaultMonth} editor={editor} />;
  }

  const presets = isoPresets(today);
  const months = monthsInRange(range).length;

  return (
    <>
      <PageHead title="Rekap ISO" sub="Rekaman mutu ISO 9001 & SNI: form F-IB-01 s/d F-IB-16 dalam satu tempat. Data PO, produksi, mix desain, uji tekan, dan barang masuk masuk otomatis; form lainnya diisi langsung di sini. Pilih rentang tanggal, lalu unduh Excel dalam format form yang sama.">
        {!fieldOnly && <ExportAllButton range={range} codes={forms.map((f) => f.code)} printedBy={user.name} />}
      </PageHead>
      <Ok ok={one(sp.ok)} />
      {error && <p className="alert alert-warn" role="status" style={{ marginBottom: 16 }}>{error}</p>}

      <form className="filter-bar" method="get">
        <input type="hidden" name="tab" value={tab} />
        {tab === "form" && <input type="hidden" name="form" value={code} />}
        <div className="field"><label htmlFor="iso-dari">Dari tanggal</label><DateField id="iso-dari" name="dari" defaultValue={range.from} required /></div>
        <div className="field"><label htmlFor="iso-sampai">Sampai tanggal</label><DateField id="iso-sampai" name="sampai" defaultValue={range.to} required /></div>
        <button type="submit" className="btn btn-blue btn-sm">Tampilkan</button>
        <div className="presets">
          {presets.map((p) => (
            <Link key={p.key} href={isoUrl({ range: p.range, tab, code })} aria-current={p.range.from === range.from && p.range.to === range.to ? "page" : undefined}>{p.label}</Link>
          ))}
        </div>
        <p className="small muted" style={{ marginLeft: "auto" }}>Periode <b>{rangeText(range)}</b>{months > 1 ? ` · ${months} bulan` : ""}</p>
      </form>

      <nav className="seg" aria-label="Bagian Rekap ISO" style={{ marginBottom: 16 }}>
        {TABS.filter((t) => !fieldOnly || t.key === "form").map((t) => (
          <Link key={t.key} href={isoUrl({ range, tab: t.key, code })} aria-current={t.key === tab ? "page" : undefined}>{t.label}</Link>
        ))}
      </nav>

      {tab === "ringkasan" && <SummaryTab overview={overview} range={range} visible={forms.map((f) => f.code)} tasks={<TasksPanel tasks={tasks} range={range} userId={user.id} isOffice={isOffice} canAll={canAssignAny(user.roles)} canManage={false} empty={forms.map((f) => f.code).filter((c) => MUST_FILL[c] && !overview.counts[c])} />} />}
      {objectivesTab}
      {formsTab}

      <p className="small muted" style={{ marginTop: 20 }}>
        File form asli: folder “Data Form Istana Block” (Rev. 00, terbit 15/10/2026). Alamat di form tertulis No.121 — samakan dengan dokumen lain sebelum audit.
      </p>
    </>
  );
}
