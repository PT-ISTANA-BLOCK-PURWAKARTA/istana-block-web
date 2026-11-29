"use client";

// Input banyak transaksi Operational U-Ditch sekaligus (gaya Zahir): tabel baris, tiap baris boleh 2 sumber dana.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveUditchBatch, type BatchRow } from "@/app/anak-usaha/(panel)/uditch/batchActions";

type Opt = { value: string; label: string; group?: string };

const blank = (date: string, direction: "masuk" | "keluar" = "keluar", account1 = "tf_lina"): BatchRow => ({ entryDate: date, direction, item: "", party: "", category: "", account1, amount1: "", account2: "", amount2: "", pic: "", note: "" });
const num = (s: string) => { const v = Number(String(s ?? "").replace(/[^\d,-]/g, "").replace(",", ".")); return Number.isFinite(v) ? v : 0; };

function Grouped({ options, value, onChange, label, empty }: { options: Opt[]; value: string; onChange: (v: string) => void; label: string; empty: string }) {
  const groups = [...new Set(options.map((o) => o.group ?? ""))];
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">{empty}</option>
      {groups.map((g) => g ? <optgroup key={g} label={g}>{options.filter((o) => o.group === g).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup> : options.filter((o) => !o.group).map((o) => <option key={o.value} value={o.value}>{o.label}</option>))}
    </select>
  );
}

export function UditchBatchForm({ today, accounts, categoriesIn, categoriesOut, pics }: { today: string; accounts: Opt[]; categoriesIn: Opt[]; categoriesOut: Opt[]; pics: string[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<BatchRow[]>(() => Array.from({ length: 5 }, () => blank(today)));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const set = (i: number, patch: Partial<BatchRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const filled = rows.filter((r) => r.item.trim() || num(r.amount1) || num(r.amount2));
  const sum = (d: "masuk" | "keluar") => filled.filter((r) => r.direction === d).reduce((s, r) => s + num(r.amount1) + num(r.amount2), 0);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    const res = await saveUditchBatch(rows);
    setBusy(false);
    if (res.error) return setMsg({ kind: "err", text: res.error });
    setMsg({ kind: "ok", text: res.ok ?? "Tersimpan." });
    setRows(Array.from({ length: 5 }, () => blank(rows[0]?.entryDate || today)));
    router.refresh();
  };
  return (
    <div className="ub">
      {msg && <p className={`alert ${msg.kind === "ok" ? "alert-ok" : "alert-error"}`} role={msg.kind === "err" ? "alert" : undefined}>{msg.text}</p>}
      <div className="ub-scroll">
        <table className="ub-table">
          <thead>
            <tr>
              <th>#</th><th>Tanggal</th><th>Arah</th><th>Keterangan / barang</th><th>Nama (toko / pihak)</th><th>Kategori</th>
              <th>Sumber dana 1</th><th>Nominal 1</th><th>Sumber dana 2 <span className="help">opsional</span></th><th>Nominal 2</th><th>PIC</th><th>Catatan</th><th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="ub-no">{i + 1}</td>
                <td><input type="date" value={r.entryDate} onChange={(e) => set(i, { entryDate: e.target.value })} aria-label={`Tanggal baris ${i + 1}`} /></td>
                <td>
                  <select value={r.direction} onChange={(e) => set(i, { direction: e.target.value as "masuk" | "keluar", category: "" })} aria-label={`Arah baris ${i + 1}`}>
                    <option value="keluar">Keluar</option><option value="masuk">Masuk</option>
                  </select>
                </td>
                <td><input value={r.item} onChange={(e) => set(i, { item: e.target.value })} aria-label={`Keterangan baris ${i + 1}`} className="ub-wide" /></td>
                <td><input value={r.party} onChange={(e) => set(i, { party: e.target.value })} aria-label={`Nama baris ${i + 1}`} /></td>
                <td><Grouped options={r.direction === "masuk" ? categoriesIn : categoriesOut} value={r.category} onChange={(v) => set(i, { category: v })} label={`Kategori baris ${i + 1}`} empty="Belum dikategorikan" /></td>
                <td><Grouped options={accounts} value={r.account1} onChange={(v) => set(i, { account1: v })} label={`Sumber dana 1 baris ${i + 1}`} empty="Pilih…" /></td>
                <td><input inputMode="numeric" value={r.amount1} onChange={(e) => set(i, { amount1: e.target.value })} aria-label={`Nominal 1 baris ${i + 1}`} className="ub-num" /></td>
                <td><Grouped options={accounts} value={r.account2} onChange={(v) => set(i, { account2: v })} label={`Sumber dana 2 baris ${i + 1}`} empty="—" /></td>
                <td><input inputMode="numeric" value={r.amount2} disabled={!r.account2} onChange={(e) => set(i, { amount2: e.target.value })} aria-label={`Nominal 2 baris ${i + 1}`} className="ub-num" /></td>
                <td>
                  <select value={r.pic} onChange={(e) => set(i, { pic: e.target.value })} aria-label={`PIC baris ${i + 1}`}><option value="">-</option>{pics.map((p) => <option key={p}>{p}</option>)}</select>
                </td>
                <td><input value={r.note} onChange={(e) => set(i, { note: e.target.value })} aria-label={`Catatan baris ${i + 1}`} /></td>
                <td>
                  <button type="button" className="link-btn" title="Salin baris" onClick={() => setRows((rs) => [...rs.slice(0, i + 1), { ...r }, ...rs.slice(i + 1)])}>Salin</button>{" "}
                  <button type="button" className="link-btn" title="Hapus baris" disabled={rows.length <= 1} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>Hapus</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ub-foot">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows((rs) => [...rs, blank(rs[rs.length - 1]?.entryDate || today, rs[rs.length - 1]?.direction, rs[rs.length - 1]?.account1 || "tf_lina")])}>+ Tambah baris</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows((rs) => [...rs, ...Array.from({ length: 5 }, () => blank(rs[rs.length - 1]?.entryDate || today))])}>+ 5 baris</button>
        <span className="ub-sum">{filled.length} transaksi · masuk Rp {sum("masuk").toLocaleString("id-ID")} · keluar Rp {sum("keluar").toLocaleString("id-ID")}</span>
        <button type="button" className="btn btn-blue btn-sm" disabled={busy || !filled.length} onClick={save}>{busy ? "Menyimpan…" : `Simpan ${filled.length || ""} transaksi`}</button>
      </div>
    </div>
  );
}
