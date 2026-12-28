// "Buat PO & sopir" dari invoice (Keuangan) — sama dengan app kirim (19/12/2026): PO + surat jalan + tugas sopir sekaligus.
// Dikirim sopir kita (sopir & kendaraan boleh langsung dipilih atau nanti), diambil tamu, atau kita sewa mobil (langsung selesai).
import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { DeliveryFromInvoiceForm, type DeliveryRow } from "@/components/erp/DeliveryFromInvoiceForm";
import { BackLink, PageHead } from "@/components/erp/ui";
import { getDb, schema } from "@/db";
import { requireSales } from "@/lib/auth";
import { orderProgress } from "@/lib/erp/orders";
import type { InvoiceLine } from "@/lib/erp/salesInvoice";
import { parseSetName } from "@/lib/erp/uditchSet";
import { today } from "@/lib/erp/util";
import { isServiceName } from "@/lib/erp/services";
import { shippedBefore } from "@/lib/erp/deliveryApproval";
import { invoiceShipping } from "@/lib/erp/invoiceTrips";
import { assignOptions } from "@/lib/ops/assignOptions";

export const metadata = { title: "Buat PO & sopir" };
export const dynamic = "force-dynamic";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export default async function KirimDariInvoice({ params }: { params: Promise<{ id: string }> }) {
  await requireSales();
  const { id } = await params;
  const db = await getDb();
  const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
  if (!inv || ["ud", "eib", "ibn"].includes(inv.issuer)) notFound();
  const items = inv.items as unknown as InvoiceLine[];
  const order = inv.orderId ? await db.query.orders.findFirst({ where: eq(schema.orders.id, inv.orderId) }) : undefined;
  const live = order && order.status !== "batal" && order.status !== "selesai" ? order : undefined;
  const catalog = await db.select({ id: schema.items.id, code: schema.items.code, name: schema.items.name, unit: schema.items.unit }).from(schema.items).where(eq(schema.items.active, true)).orderBy(asc(schema.items.name));
  const prog = live ? await orderProgress(db, live.id) : [];
  const lines = live ? await db.select().from(schema.orderLines).where(eq(schema.orderLines.orderId, live.id)) : [];
  const guess = (name: string) => {
    // Set U-Ditch: barang stok yang keluar = U-Ditch-nya (2 cover ikut keluar otomatis saat posting).
    const set = parseSetName(name);
    if (set) return catalog.find((c) => norm(c.name) === norm(set.uditch))?.id ?? "";
    const n = norm(name);
    return (catalog.find((c) => norm(c.name) === n) ?? catalog.find((c) => n.includes(norm(c.name)) && norm(c.name).length > 3) ?? catalog.find((c) => norm(c.name).includes(n) && n.length > 3))?.id ?? "";
  };
  // Baris jasa / ongkos (mis. jasa bongkar, ongkos kirim) tidak ikut dimuat — tidak ditampilkan (19/12/2026, sama dengan app kirim).
  const rows: DeliveryRow[] = items.flatMap((it, index) => {
    if (isServiceName(it.name)) return [];
    const ol = lines.find((l) => l.sort === index);
    const p = ol ? prog.find((x) => x.id === ol.id) : undefined;
    return [{ index, name: it.name, unit: it.unit, quantity: Number(it.quantity) || 0, scheduled: p?.scheduled ?? 0, itemId: ol?.itemId ?? guess(it.name), fixedItem: ol ? (catalog.find((c) => c.id === ol.itemId)?.name ?? p?.name ?? "-") : null }];
  });
  const [{ drivers, vehicles }, ship] = await Promise.all([assignOptions(db), invoiceShipping(db, [inv]).then((m) => m.get(inv.id)!)]);
  // Kiriman app kirim ikut dihitung sebagai sudah ada surat jalan, jadi "sisa" di sini sama dengan di daftar invoice.
  for (const r of rows) { const left = ship.rest.find((x) => x.index === r.index)?.left; if (left !== undefined) r.scheduled = Math.max(0, r.quantity - left); else if (ship.elsewhere?.[r.index]) r.scheduled += ship.elsewhere[r.index]; }
  const viaKirim = ship.trips.filter((t) => t.from === "kirim" && !t.batal).length;
  return (
    <>
      <BackLink href={`/akuntansi/dokumen/invoice/${inv.id}`}>{inv.number}</BackLink>
      <PageHead title="Buat PO & sopir" sub={`${inv.customerName} · invoice ${inv.number}${live ? ` · PO pengiriman ${live.number}` : ""}`} />
      <p className="small muted">Sekali simpan: <b>PO, surat jalan &amp; tugas sopir</b> jadi. Sopir boleh dipilih sekarang atau nanti (dari surat jalan / Operasional). Diambil tamu &amp; sewa mobil langsung selesai tanpa tugas sopir. Stok barang keluar sesuai isi surat jalan ini.</p>
      {viaKirim > 0 && ship.elsewhere && <p className="alert alert-info">{viaKirim} kiriman lewat <b>app kirim</b> sudah dikurangkan dari sisa di bawah. PO baru dari sini tidak muncul di app kirim, jadi sisa invoice ini selanjutnya dikirim dari sini saja.</p>}
      {!ship.elsewhere && <p className="alert alert-warn">Rincian kiriman invoice ini di app kirim{inv.orderPoNumber ? <> (PO <b>{inv.orderPoNumber}</b>)</> : null} tidak terbaca atau barangnya berbeda, jadi sisanya tidak pasti. Kirim dari app kirim supaya stok tidak terpotong dua kali.</p>}
      <DeliveryFromInvoiceForm
        invoiceId={inv.id}
        rows={rows}
        items={catalog.map((c) => ({ value: c.id, label: `${c.code ? `${c.code} · ` : ""}${c.name}${c.unit ? ` (${c.unit})` : ""}` }))}
        unpaid={!(inv.paidAmount ?? 0) && inv.status !== "dp" && inv.status !== "lunas" && !(await shippedBefore(db, inv.shipments))}
        defaults={{ date: today(), address: live?.address || inv.customerAddress || "", mapsUrl: live?.mapsUrl ?? "", siteContact: live?.siteContact || inv.customerPhone || "" }}
        drivers={drivers}
        vehicles={vehicles}
      />
    </>
  );
}
