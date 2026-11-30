"use client";

// Label status invoice yang bisa diklik di daftar → pilih status baru. Lunas meminta tanggal dilunasi, jumlah, dan metode
// (tercatat sebagai pembayaran). Kembali ke Draft / Terkirim dari Lunas / DP menghapus pembayaran → minta konfirmasi.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { quickInvoiceStatus } from "@/app/akuntansi/actions/documents";
import { INVOICE_STATUS_LABEL } from "@/lib/erp/salesInvoice";

const toDmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function InvoiceStatusMenu({ id, number, status, grandTotal, paid, methods, today, canEdit }: {
  id: string; number: string; status: string; grandTotal: number; paid: number; methods: string[]; today: string; canEdit: boolean;
}) {
  const router = useRouter();
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState(String(Math.round(grandTotal)));
  const [method, setMethod] = useState(methods[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pos, setPos] = useState<React.CSSProperties>({});
  // Menu melayang (fixed) agar tidak terpotong tabel yang bisa digulir; buka ke atas bila ruang di bawah sempit.
  const place = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.right - 260, window.innerWidth - 268));
    setPos(window.innerHeight - r.bottom < 340 ? { position: "fixed", left, bottom: window.innerHeight - r.top + 4, top: "auto" } : { position: "fixed", left, top: r.bottom + 4 });
  };
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    const hide = () => setOpen(false);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); window.removeEventListener("scroll", hide, true); window.removeEventListener("resize", hide); };
  }, [open]);
  const label = INVOICE_STATUS_LABEL[status] ?? status;
  if (!canEdit) return <span className={`inv-st inv-st-${status}`}>{label}</span>;
  const run = async (next: string) => {
    if (next === status && next !== "lunas") return setOpen(false);
    if ((next === "draft" || next === "terkirim") && paid > 0 && !window.confirm(`Ubah ${number} ke ${INVOICE_STATUS_LABEL[next]}? Catatan pembayaran Rp ${Math.round(paid).toLocaleString("id-ID")} ikut dihapus.`)) return;
    setBusy(true);
    setErr(null);
    const res = await quickInvoiceStatus(id, next, next === "lunas" ? { date, amount: Number(amount.replace(/[^\d]/g, "")), method } : undefined);
    setBusy(false);
    if (res.error) return setErr(res.error);
    setOpen(false);
    setPick(null);
    router.refresh();
  };
  return (
    <span className="inv-stm" ref={ref} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <button type="button" className={`inv-st inv-st-${status} is-btn`} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { place(e.currentTarget); setOpen((o) => !o); setPick(null); setErr(null); }}>
        {label}
      </button>
      {open && (
        <span className="inv-stm-menu" role="menu" aria-label={`Ubah status ${number}`} style={pos} onScroll={(e) => e.stopPropagation()}>
          <span className="inv-stm-h">Ubah status {number}</span>
          {Object.entries(INVOICE_STATUS_LABEL).map(([k, l]) => (
            <button key={k} type="button" role="menuitemradio" aria-checked={k === status} disabled={busy} className={`inv-stm-opt${k === status ? " is-on" : ""}${pick === k ? " is-pick" : ""}`}
              onClick={() => (k === "lunas" ? setPick("lunas") : run(k))}>
              {k === status ? "✓ " : ""}{l}
            </button>
          ))}
          {pick === "lunas" && (
            <span className="inv-stm-pay">
              <label>Tanggal dilunasi <small>({toDmy(date)})</small><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
              <label>Jumlah dibayar (total)<input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
              <label>Metode<select value={method} onChange={(e) => setMethod(e.target.value)}>{methods.map((m) => <option key={m}>{m}</option>)}</select></label>
              <button type="button" className="btn btn-sm inv-stm-go" disabled={busy || !date} onClick={() => run("lunas")}>{busy ? "Menyimpan…" : "Simpan · tandai Lunas"}</button>
            </span>
          )}
          {err && <span className="inv-stm-err" role="alert">{err}</span>}
        </span>
      )}
    </span>
  );
}
