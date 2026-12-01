"use client";

// Kas Keluar / Kas Masuk Operational U-Ditch gaya Zahir (sama dengan form Kas Keuangan): Sumber Dana, Penerima/Dari, PIC,
// Tanggal, Sebesar, Memo, tabel Alokasi Dana (Kode · Kategori · Keterangan · Nilai) — banyak baris langsung, sekali Rekam.
import Link from "next/link";
import { useMemo, useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { DateField, Select } from "@/components/ui";
import { Icon } from "@/components/panel/Icon";
import { formatAmount, parseRupiah } from "@/lib/erp/util";
import type { FormState } from "@/components/admin/FormMessage";
import { saveUditchKas } from "@/app/anak-usaha/(panel)/uditch/kasActions";
import { PickerDialog } from "../PickerDialog";

type Line = { category: string; item: string; amount: string };
type Cat = { code: string; label: string; group: string };

/** Dipakai juga untuk Kas IBN: unit = nama di judul, base = halaman daftar, action = simpan, catLabel = nama kolom kategori/akun. */
export function UditchKasForm({ kind, today, accounts, categories, parties, pics, unit = "U-Ditch", base = "/anak-usaha/uditch", action = saveUditchKas, catLabel = "Kategori" }: {
  kind: "masuk" | "keluar"; today: string; accounts: { value: string; label: string }[]; categories: Cat[]; parties: string[]; pics: string[];
  unit?: string; base?: string; action?: (prev: FormState, form: FormData) => Promise<FormState>; catLabel?: string;
}) {
  const blank = (): Line => ({ category: "", item: "", amount: "" });
  const [rows, setRows] = useState<Line[]>(() => [blank()]);
  const [cur, setCur] = useState(0);
  const [picker, setPicker] = useState<number | null>(null);
  const catBy = useMemo(() => new Map(categories.map((c) => [c.code, c])), [categories]);
  const total = rows.reduce((s, r) => s + parseRupiah(r.amount), 0);
  const who = kind === "keluar" ? "Penerima" : "Dari";
  const update = (i: number, patch: Partial<Line>) =>
    setRows((rs) => {
      const next = rs.map((r, j) => (j === i ? { ...r, ...patch } : r));
      const last = next[next.length - 1];
      // Seperti Zahir: selalu ada satu baris kosong di bawah.
      return last.category || last.item || last.amount ? [...next, blank()] : next;
    });
  const json = JSON.stringify(rows.filter((r) => r.category || r.item || parseRupiah(r.amount)).map((r) => ({ category: r.category, item: r.item, amount: parseRupiah(r.amount) })));
  return (
    <ActionForm action={action}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="lines" value={json} />
      <div className="zk">
        <div className="zk-title">
          <h1><Icon name={kind === "keluar" ? "pay" : "receive"} size={22} /> {kind === "keluar" ? "Kas Keluar" : "Kas Masuk"} {unit}</h1>
          <Link href={`${base}/kas?jenis=${kind === "keluar" ? "masuk" : "keluar"}`} className="btn btn-ghost btn-sm">{kind === "keluar" ? "Kas Masuk" : "Kas Keluar"}</Link>
          <Link href={base} className="btn btn-ghost btn-sm zk-list">Daftar transaksi</Link>
        </div>

        <div className="zk-head">
          <label className="zk-l" htmlFor="uk-acc" style={{ gridArea: "al" }}>Sumber Dana :</label>
          <div className="zk-acc" style={{ gridArea: "acc" }}><Select id="uk-acc" name="account" defaultValue={accounts[0]?.value} required options={accounts} /></div>

          <label className="zk-l" htmlFor="uk-who" style={{ gridArea: "wl" }}>{who} :</label>
          <input id="uk-who" name="party" list="uk-parties" style={{ gridArea: "who" }} placeholder={kind === "keluar" ? "toko / penerima" : "pemberi"} maxLength={160} />

          <label className="zk-l" htmlFor="uk-pic" style={{ gridArea: "nl" }}>PIC :</label>
          <div style={{ gridArea: "no" }}><Select id="uk-pic" name="pic" defaultValue="" options={[{ value: "", label: "-" }, ...pics.map((p) => ({ value: p, label: p }))]} /></div>

          <label className="zk-l" htmlFor="uk-date" style={{ gridArea: "dl" }}>Tanggal :</label>
          <div style={{ gridArea: "date" }}><DateField id="uk-date" name="date" defaultValue={today} required /></div>

          <span className="zk-l" style={{ gridArea: "sl" }}>Sebesar :</span>
          <output className="zk-amt" style={{ gridArea: "amt" }} aria-live="polite">{total ? `Rp${formatAmount(total)}` : ""}</output>

          <label className="zk-l" htmlFor="uk-memo" style={{ gridArea: "ml" }}>Memo :</label>
          <input id="uk-memo" name="memo" style={{ gridArea: "memo" }} maxLength={300} placeholder="keterangan umum (dipakai bila baris tanpa keterangan)" />
        </div>
        <datalist id="uk-parties">{parties.map((p) => <option key={p} value={p} />)}</datalist>

        <h2 className="zk-sub">Alokasi Dana :</h2>
        <div className="zk-grid" role="table" aria-label="Alokasi dana">
          <div className="zk-row uk-row zk-th" role="row">
            <span role="columnheader">Kode</span><span role="columnheader">{catLabel}</span><span role="columnheader">Keterangan / barang</span>
            <span role="columnheader" className="num">Nilai</span>
          </div>
          {rows.map((r, i) => {
            const c = catBy.get(r.category);
            return (
              <div key={i} role="row" className={`zk-row uk-row${i === cur ? " is-cur" : ""}`} onFocusCapture={() => setCur(i)} onClick={() => setCur(i)}>
                <button type="button" className="zk-cell" onClick={() => setPicker(i)} aria-label={`Kode kategori baris ${i + 1}`}>{c?.code ?? ""}</button>
                <button type="button" className="zk-cell zk-name" onClick={() => setPicker(i)} aria-label={`${catLabel} baris ${i + 1}`}>{c?.label ?? ""}</button>
                <input className="zk-cell" aria-label={`Keterangan baris ${i + 1}`} value={r.item} onChange={(e) => update(i, { item: e.target.value })} maxLength={300} />
                <input className="zk-cell num" inputMode="numeric" aria-label={`Nilai baris ${i + 1}`} value={r.amount}
                  onChange={(e) => update(i, { amount: e.target.value })}
                  onBlur={(e) => { const n = parseRupiah(e.target.value); if (n) update(i, { amount: formatAmount(n) }); }} />
              </div>
            );
          })}
        </div>

        <div className="zk-foot">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows((rs) => { const n = rs.filter((_, j) => j !== cur); return n.length && !(n[n.length - 1].category || n[n.length - 1].item || n[n.length - 1].amount) ? n : [...n, blank()]; })}>Hapus Baris</button>
          <span className="zk-total">Total <b>Rp{formatAmount(total)}</b></span>
          <Link href={base} className="btn btn-ghost btn-sm">Batal</Link>
          <SubmitButton className="btn btn-blue btn-sm" pendingText="Merekam…">Rekam</SubmitButton>
        </div>
      </div>

      <PickerDialog
        open={picker !== null}
        title={kind === "keluar" ? `${catLabel} pengeluaran` : `${catLabel} pemasukan`}
        columns={["Kode", catLabel, "Kelompok"]}
        rows={categories.map((c) => ({ id: c.code, cells: [c.code, c.label, c.group] }))}
        selectedId={picker !== null ? rows[picker]?.category : null}
        clearLabel={catLabel === "Akun" ? "Belum ada akun" : "Belum dikategorikan"}
        onPick={(id) => { if (picker !== null) update(picker, { category: id }); setPicker(null); }}
        onClose={() => setPicker(null)}
      />
    </ActionForm>
  );
}
