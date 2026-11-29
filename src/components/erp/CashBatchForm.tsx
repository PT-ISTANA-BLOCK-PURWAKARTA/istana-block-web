"use client";

// Kas IB · input banyak transaksi sekaligus: tiap baris = satu Kas Masuk / Kas Keluar dengan SATU akun lawan.
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { saveCashBatch, type CashBatchRow } from "@/app/akuntansi/actions/cashBatch";

type Acc = { id: string; code: string; name: string };
type Contact = { id: string; code: string; name: string };

const blank = (date: string, kind: "masuk" | "keluar" = "keluar", cash = ""): CashBatchRow & { contactName: string } => ({ kind, date, cashAccountId: cash, accountId: "", amount: "", memo: "", contactId: "", contactName: "" });
const num = (s: string) => { const v = Number(String(s ?? "").replace(/[^\d,-]/g, "").replace(",", ".")); return Number.isFinite(v) ? v : 0; };

export function CashBatchForm({ today, cashAccounts, accounts, contacts, defaultKind }: { today: string; cashAccounts: Acc[]; accounts: Acc[]; contacts: Contact[]; defaultKind: "masuk" | "keluar" }) {
  const router = useRouter();
  const firstCash = cashAccounts[0]?.id ?? "";
  const [rows, setRows] = useState(() => Array.from({ length: 5 }, () => blank(today, defaultKind, firstCash)));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const byName = useMemo(() => new Map(contacts.map((c) => [`${c.code ? `${c.code} · ` : ""}${c.name}`, c.id])), [contacts]);
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const filled = rows.filter((r) => num(r.amount) || r.memo.trim() || r.accountId);
  const sum = (k: "masuk" | "keluar") => filled.filter((r) => r.kind === k).reduce((s, r) => s + num(r.amount), 0);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    const res = await saveCashBatch(rows.map(({ contactName, ...r }) => ({ ...r, contactId: byName.get(contactName) ?? "" })));
    setBusy(false);
    if (res.error) return setMsg({ kind: "err", text: res.error });
    setMsg({ kind: "ok", text: res.ok ?? "Tersimpan." });
    const last = rows[rows.length - 1];
    setRows(Array.from({ length: 5 }, () => blank(last?.date || today, last?.kind ?? defaultKind, last?.cashAccountId || firstCash)));
    router.refresh();
  };
  const accOpts = accounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>);
  return (
    <div className="ub">
      {msg && <p className={`alert ${msg.kind === "ok" ? "alert-ok" : "alert-error"}`} role={msg.kind === "err" ? "alert" : undefined}>{msg.text}</p>}
      <div className="ub-scroll">
        <table className="ub-table" style={{ minWidth: 1100 }}>
          <thead><tr><th>#</th><th>Jenis</th><th>Tanggal</th><th>Kas / bank</th><th>Akun (satu akun)</th><th>Keterangan</th><th>Nama (opsional)</th><th>Jumlah (Rp)</th><th /></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="ub-no">{i + 1}</td>
                <td><select value={r.kind} onChange={(e) => set(i, { kind: e.target.value as "masuk" | "keluar" })} aria-label={`Jenis baris ${i + 1}`}><option value="keluar">Kas Keluar</option><option value="masuk">Kas Masuk</option></select></td>
                <td><input type="date" value={r.date} onChange={(e) => set(i, { date: e.target.value })} aria-label={`Tanggal baris ${i + 1}`} /></td>
                <td><select value={r.cashAccountId} onChange={(e) => set(i, { cashAccountId: e.target.value })} aria-label={`Kas baris ${i + 1}`}><option value="">Pilih…</option>{cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></td>
                <td><select value={r.accountId} onChange={(e) => set(i, { accountId: e.target.value })} aria-label={`Akun baris ${i + 1}`} style={{ minWidth: 220 }}><option value="">Pilih akun…</option>{accOpts}</select></td>
                <td><input value={r.memo} onChange={(e) => set(i, { memo: e.target.value })} aria-label={`Keterangan baris ${i + 1}`} className="ub-wide" /></td>
                <td><input list="cb-contacts" value={r.contactName} onChange={(e) => set(i, { contactName: e.target.value })} aria-label={`Nama baris ${i + 1}`} /></td>
                <td><input inputMode="numeric" value={r.amount} onChange={(e) => set(i, { amount: e.target.value })} aria-label={`Jumlah baris ${i + 1}`} className="ub-num" /></td>
                <td>
                  <button type="button" className="link-btn" onClick={() => setRows((rs) => [...rs.slice(0, i + 1), { ...r }, ...rs.slice(i + 1)])}>Salin</button>{" "}
                  <button type="button" className="link-btn" disabled={rows.length <= 1} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>Hapus</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <datalist id="cb-contacts">{[...byName.keys()].map((n) => <option key={n} value={n} />)}</datalist>
      <div className="ub-foot">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows((rs) => { const l = rs[rs.length - 1]; return [...rs, blank(l?.date || today, l?.kind ?? defaultKind, l?.cashAccountId || firstCash)]; })}>+ Tambah baris</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows((rs) => { const l = rs[rs.length - 1]; return [...rs, ...Array.from({ length: 5 }, () => blank(l?.date || today, l?.kind ?? defaultKind, l?.cashAccountId || firstCash))]; })}>+ 5 baris</button>
        <span className="ub-sum">{filled.length} transaksi · masuk Rp {sum("masuk").toLocaleString("id-ID")} · keluar Rp {sum("keluar").toLocaleString("id-ID")}</span>
        <button type="button" className="btn btn-blue btn-sm" disabled={busy || !filled.length} onClick={save}>{busy ? "Merekam…" : `Rekam ${filled.length || ""} transaksi`}</button>
      </div>
    </div>
  );
}
