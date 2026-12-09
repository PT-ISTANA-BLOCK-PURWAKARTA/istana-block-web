import { PageHead } from "@/components/erp/ui";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { getDb } from "@/db";
import { opsAccess } from "@/lib/erp/ops";
import { listDoneOrders, listPendingOrders } from "@/lib/erp/pendingOrders";
import { formatQty } from "@/lib/erp/util";
import { setOrderDone } from "@/app/operasional/actions/pendingOrders";

// Pending Order ala layar pesanan dapur (KOT): satu kartu per invoice yang sudah DP / dibayar tapi barang belum selesai dikirim.
export const metadata = { title: "Pending Order" };

const tgl = (d: Date | null) => (d ? d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }) : "-");
const rp = (n: number) => `Rp ${Math.round(n).toLocaleString("id-ID")}`;
const ageDays = (d: Date) => Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000));
const TRIP: Record<string, string> = { dijadwalkan: "Menunggu berangkat", dimuat: "Menunggu berangkat", berangkat: "Dalam perjalanan", tiba: "Sudah tiba", tertunda: "Tertunda", terkirim: "Terkirim" };

export default async function PendingOrderPage() {
  const { perms } = await opsAccess();
  const office = perms.has("pesanan") || perms.has("keuangan");
  const money = perms.has("keuangan");
  const db = await getDb();
  const [rows, done] = await Promise.all([listPendingOrders(db), office ? listDoneOrders(db) : Promise.resolve([])]);
  return (<>
    <PageHead title="Pending Order" />
    <p className="muted" style={{ marginTop: -8 }}>Invoice yang sudah DP / dibayar tetapi barang belum semua terkirim. Paling lama di depan · hijau &lt; 3 hari, kuning 3–6 hari, merah ≥ 7 hari.{office ? " Invoice lama yang sebenarnya sudah beres: tekan “Orderan selesai”." : ""}</p>
    {!rows.length ? <div className="admin-card"><p className="muted">Tidak ada pending order. Semua orderan yang sudah DP sudah terkirim.</p></div> : (
      <div className="kot-grid">
        {rows.map((r) => {
          const days = ageDays(r.paidAt ?? r.invoiceDate);
          const tone = days >= 7 ? "kot-red" : days >= 3 ? "kot-amber" : "kot-green";
          return (
            <article key={r.id} className={`kot-card ${tone}`}>
              <header className="kot-head">
                <div><b>{r.customerName}</b><div className="small">{r.number} · invoice {tgl(r.invoiceDate)}</div></div>
                <div className="kot-age"><b>{days}</b><span>hari</span></div>
              </header>
              <div className="kot-body">
                <p className="small muted">{r.paidAt ? `DP / bayar ${tgl(r.paidAt)}` : "Sudah ada pembayaran"}{money ? ` · ${rp(r.paidAmount)} dari ${rp(r.grandTotal)}` : ""}</p>
                <table className="kot-lines"><thead><tr><th>Barang</th><th className="num">Pesan</th><th className="num">Kirim</th><th className="num">Sisa</th></tr></thead>
                  <tbody>{r.lines.map((l, i) => (
                    <tr key={i}><td>{l.name}</td><td className="num">{formatQty(l.quantity)}</td><td className="num">{formatQty(l.shipped)}</td>
                      <td className={`num ${l.remaining > 0 ? "text-danger" : "text-ok"}`}><b>{l.remaining > 0 ? `${formatQty(l.remaining)} ${l.unit}` : "✓"}</b></td></tr>
                  ))}</tbody></table>
                {r.trips.length > 0 && <ul className="kot-trips">{r.trips.map((t, i) => <li key={i}>🚚 {t.number} · <span className={t.status === "terkirim" ? "text-ok" : "text-warn"}>{TRIP[t.status] ?? t.status}</span></li>)}</ul>}
              </div>
              {office && (
                <ActionForm action={setOrderDone} className="kot-foot">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="done" value="1" />
                  <input name="note" placeholder="Catatan (opsional)" aria-label="Catatan orderan selesai" />
                  <SubmitButton className="btn btn-ghost btn-sm" pendingText="Mencatat…">✓ Orderan selesai</SubmitButton>
                </ActionForm>
              )}
            </article>
          );
        })}
      </div>
    )}
    {office && done.length > 0 && (
      <details className="admin-card" style={{ marginTop: 16 }}>
        <summary><b>Ditandai selesai manual ({done.length})</b></summary>
        <div className="admin-table"><table><tbody>{done.map((d) => (
          <tr key={d.id}><td><b>{d.number}</b> · {d.customerName}</td><td className="small muted">{d.by} · {tgl(d.at)}{d.note ? ` · ${d.note}` : ""}</td>
            <td><ActionForm action={setOrderDone}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="done" value="0" /><SubmitButton className="btn btn-ghost btn-sm" pendingText="…">Kembalikan</SubmitButton></ActionForm></td></tr>
        ))}</tbody></table></div>
      </details>
    )}
  </>);
}
