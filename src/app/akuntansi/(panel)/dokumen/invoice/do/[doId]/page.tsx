// Detail DO toko / material: sisa per barang, ambil barang (surat jalan), pindahkan surat jalan lama, log ambil barang. 10/12/2026.
import { PrintLink } from "@/components/docs/PrintLink";
import { ShareButton } from "@/components/team/ShareButton";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/erp/ActionButton";
import { DeliveryOrderForm, DoPickupForm } from "@/components/erp/DeliveryOrderForms";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { InvoiceSubTabs } from "@/components/erp/InvoiceSubTabs";
import { BackLink, PageHead } from "@/components/erp/ui";
import { STATUS_LABEL } from "@/components/ops/delivery/status";
import type { DeliveryStatus } from "@/db/erp";
import { getDb, schema } from "@/db";
import { requireSales } from "@/lib/auth";
import { getDeliveryOrder, looseDeliveries } from "@/lib/erp/deliveryOrders";
import { today } from "@/lib/erp/util";
import { deleteDeliveryOrder, moveDeliveriesToDo, setDeliveryOrderStatus } from "@/app/akuntansi/actions/deliveryOrders";

export const metadata = { title: "DO toko / material" };
export const dynamic = "force-dynamic";

const num = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
const rp = (n: number) => `Rp ${Math.round(n).toLocaleString("id-ID")}`;

export default async function DetailDo({ params, searchParams }: { params: Promise<{ doId: string }>; searchParams: Promise<{ ubah?: string; cari?: string }> }) {
  await requireSales();
  const { doId } = await params;
  const sp = await searchParams;
  const db = await getDb();
  const d = await getDeliveryOrder(db, doId);
  if (!d) notFound();
  const catalog = await db.select({ id: schema.items.id, code: schema.items.code, name: schema.items.name, unit: schema.items.unit }).from(schema.items).where(eq(schema.items.active, true)).orderBy(asc(schema.items.name));
  const opts = catalog.map((c) => ({ value: c.id, label: `${c.code ? `${c.code} · ` : ""}${c.name}${c.unit ? ` (${c.unit})` : ""}`, name: c.name, unit: c.unit ?? undefined }));
  const loose = await looseDeliveries(db, sp.cari ?? d.customerName);
  const doLines = d.lines.filter((l) => l.index >= 0);
  return (
    <>
      <BackLink href="/akuntansi/dokumen/invoice/do">DO toko / material</BackLink>
      <PageHead title={`${d.number} · ${d.customerName}`} sub={`${d.doDate} · ${d.terms ?? "Tempo"}${d.customerPhone ? ` · ${d.customerPhone}` : ""}${d.address ? ` · ${d.address}` : ""}${d.note ? ` · ${d.note}` : ""}`}>
        <Link href={`/akuntansi/dokumen/invoice/do/${d.id}?ubah=1`} className="btn btn-ghost btn-sm">Ubah</Link>
        <ShareButton />
        {d.log.length > 0 && <PrintLink href={`/akuntansi/cetak/tagihan-do/${d.id}`} title={`Tagihan DO ${d.number}`} className="btn btn-ghost btn-sm">Preview & cetak tagihan</PrintLink>}
        {d.status !== "aktif" && <ActionButton action={setDeliveryOrderStatus.bind(null, d.id, "aktif")} label="Aktifkan" className="btn btn-ghost btn-sm" />}
        {d.status === "aktif" && <ActionButton action={setDeliveryOrderStatus.bind(null, d.id, "selesai")} label="Tandai selesai" confirmText={`Tandai ${d.number} selesai?`} className="btn btn-ghost btn-sm" />}
        {d.status === "aktif" && <ActionButton action={setDeliveryOrderStatus.bind(null, d.id, "batal")} label="Batal" confirmText={`Batalkan ${d.number}?`} className="btn btn-ghost btn-sm" />}
        {!d.log.length && <ActionButton action={deleteDeliveryOrder.bind(null, d.id)} label="Hapus" confirmText={`Hapus ${d.number}?`} className="btn btn-ghost btn-sm" />}
      </PageHead>
      <InvoiceSubTabs active="do" />
      <p className="small muted">Status: <b>{d.status === "aktif" ? "Aktif" : d.status === "selesai" ? "Selesai" : "Batal"}</b></p>
      {sp.ubah ? (
        <DeliveryOrderForm items={opts} initial={{ id: d.id, doDate: d.doDate, customerName: d.customerName, customerPhone: d.customerPhone ?? "", address: d.address ?? "", terms: d.terms ?? "Tempo", note: d.note ?? "", items: doLines.map((l) => ({ name: l.name, unit: l.unit, quantity: l.quantity ? String(l.quantity) : "", price: l.price ? String(l.price) : "", itemId: l.itemId ?? "" })) }} />
      ) : null}
      <h3 className="form-sub">Barang DO</h3>
      <div className="admin-table">
        <table>
          <thead><tr><th>Barang</th><th className="num">DO</th><th className="num">Diambil</th><th className="num">Sisa</th>{d.takenValue > 0 && <th className="num">Nilai diambil</th>}</tr></thead>
          <tbody>
            {d.lines.map((l, i) => (
              <tr key={i}>
                <td>{l.name}{l.index < 0 && <span className="small muted"> (di luar DO)</span>}</td>
                <td className="num">{l.quantity > 0 ? `${num(l.quantity)} ${l.unit}` : "—"}</td>
                <td className="num"><b>{num(l.taken)} {l.unit}</b></td>
                <td className="num">{l.remaining === null ? "—" : `${num(l.remaining)} ${l.unit}`}</td>
                {d.takenValue > 0 && <td className="num">{l.price ? rp(l.taken * l.price) : "—"}</td>}
              </tr>
            ))}
            {!d.lines.length && <tr><td colSpan={5} className="muted">Belum ada barang — klik Ubah untuk menambah barang DO.</td></tr>}
          </tbody>
          {d.takenValue > 0 && <tfoot><tr><td colSpan={4} className="num"><b>Total nilai diambil (tagihan tempo)</b></td><td className="num"><b>{rp(d.takenValue)}</b></td></tr></tfoot>}
        </table>
      </div>
      {d.status === "aktif" && doLines.length > 0 && (
        <details className="form-section" open={!d.log.length}>
          <summary><b>+ Ambil barang (buat surat jalan)</b></summary>
          <DoPickupForm doId={d.id} items={opts} defaults={{ date: today(), address: d.address ?? "", siteContact: d.customerPhone ?? "" }} rows={doLines.map((l) => ({ index: l.index, name: l.name, unit: l.unit, quantity: l.quantity, taken: l.taken, itemId: l.itemId ?? "" }))} />
        </details>
      )}
      <h3 className="form-sub">Log ambil barang ({d.log.length})</h3>
      <div className="admin-table">
        <table>
          <thead><tr><th>Tanggal</th><th>Surat jalan</th><th>Barang</th><th>Sopir / pengambil</th><th>Status</th><th /></tr></thead>
          <tbody>
            {d.log.map((e) => (
              <tr key={e.id}>
                <td>{e.date}</td>
                <td><Link href={`/akuntansi/dokumen/surat-jalan/${e.id}`}><b>{e.number}</b></Link><div className="small muted">{e.po}</div></td>
                <td className="small">{e.lines.map((l) => `${num(l.qty)} ${l.unit} ${l.name}`).join(" · ")}</td>
                <td>{e.driver ? `${e.driver}${e.plate ? ` · ${e.plate}` : ""}` : <span className="small muted">{e.note || "-"}</span>}</td>
                <td>{STATUS_LABEL[e.status as DeliveryStatus] ?? e.status}</td>
                <td>
                  <ActionForm action={moveDeliveriesToDo}>
                    <input type="hidden" name="doId" value="" /><input type="hidden" name="back" value={d.id} /><input type="hidden" name="deliveryId" value={e.id} />
                    <button className="link-btn" type="submit">Keluarkan</button>
                  </ActionForm>
                </td>
              </tr>
            ))}
            {!d.log.length && <tr><td colSpan={6} className="muted">Belum ada pengambilan.</td></tr>}
          </tbody>
        </table>
      </div>
      <details className="form-section">
        <summary><b>Pindahkan surat jalan yang sudah ada ke DO ini</b></summary>
        <form method="get" className="filter-bar"><input name="cari" defaultValue={sp.cari ?? d.customerName} placeholder="Cari nama pelanggan / nomor surat jalan" aria-label="Cari surat jalan" /><button className="btn btn-ghost btn-sm">Cari</button></form>
        <ActionForm action={moveDeliveriesToDo}>
          <input type="hidden" name="doId" value={d.id} />
          {loose.map((l) => <label key={l.id} className="check" style={{ display: "flex" }}><input type="checkbox" name="deliveryId" value={l.id} /> <span><b>{l.number}</b> · {l.date} · {l.customer ?? "-"} · <span className="small">{l.items ?? ""}</span></span></label>)}
          {!loose.length && <p className="small muted">Tidak ada surat jalan yang cocok (belum masuk DO).</p>}
          {loose.length > 0 && <div className="form-actions"><SubmitButton>Pindahkan ke {d.number}</SubmitButton></div>}
        </ActionForm>
      </details>
    </>
  );
}
