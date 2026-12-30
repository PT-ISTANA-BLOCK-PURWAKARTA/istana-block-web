// Surat jalan dari satu pengiriman, dipakai Keuangan & Operasional supaya lembarnya sama: A5 landscape, Lembar Asli + Copy, tanpa harga (pemilik 30/12/2026).
import { eq, sql } from "drizzle-orm";
import { SuratJalanSheet } from "@/components/erp/SuratJalanSheet";
import { schema, type getDb } from "@/db";
import { deliveryModeOf, externalDriverOf } from "@/lib/erp/deliveryMode";
import { kopOf } from "@/lib/erp/deliveryNote";
import { deliveryItems } from "@/lib/erp/ops";
import { customerItemName } from "@/lib/erp/uditchSet";
import { signatureUrl } from "@/lib/format";
import { getSettings } from "@/lib/settings";

/** `ops` = dibuka dari Operasional: proyek & catatan pesanan ikut tercetak. */
export async function SuratJalanPrint({ db, d, back, printedBy, ops }: { db: Awaited<ReturnType<typeof getDb>>; d: typeof schema.deliveries.$inferSelect; back: string; printedBy: string; ops?: boolean }) {
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.id, d.orderId) });
  const [site, contact, vehicle, driver, items, inv] = await Promise.all([
    getSettings(),
    order ? db.query.contacts.findFirst({ where: eq(schema.contacts.id, order.contactId) }) : undefined,
    d.vehicleId ? db.query.vehicles.findFirst({ where: eq(schema.vehicles.id, d.vehicleId) }) : undefined,
    d.driverId ? db.query.drivers.findFirst({ where: eq(schema.drivers.id, d.driverId) }) : undefined,
    deliveryItems(db, [d.id]),
    db.get<{ number: string; issuer: string; status: string; paid_amount: number | null; payment_method: string | null; signer_id: number | null; signer_name: string | null }>(sql`select number, issuer, status, paid_amount, payment_method, signer_id, signer_name from ops_sales_invoices where order_id = ${d.orderId} limit 1`),
  ]);
  const signer = inv?.signer_id ? await db.query.users.findFirst({ where: eq(schema.users.id, inv.signer_id) }) : undefined;
  // Sewa mobil / diambil tamu: sopir & plat luar dari catatan (Buat PO & sopir, 19/12/2026); pengambil = penerima.
  const ext = externalDriverOf(d.note);
  const extDriver = ext.driverName ?? (deliveryModeOf(d.note) === "ambil" ? d.receivedBy || null : null);
  const terms = !inv ? null : !inv.paid_amount ? "Belum bayar" : /tunai/i.test(inv.payment_method ?? "") ? "Cash/Tunai" : /transfer/i.test(inv.payment_method ?? "") ? "Transfer" : inv.status === "lunas" ? "Lunas" : "DP";
  return (
    <SuratJalanSheet
      kop={kopOf(inv?.issuer ?? "ib", site)}
      back={back}
      printedBy={printedBy}
      data={{
        issuer: inv?.issuer ?? "ib", number: d.number, poNumber: order?.customerRef || order?.number || null, date: d.date, terms,
        reference: inv ? { label: "No Faktur", value: inv.number } : null,
        recipient: [contact?.company || contact?.name, ops && order?.project ? `Proyek: ${order.project}` : null, order?.siteContact || contact?.phone, order?.address || contact?.address],
        note: [d.status === "batal" ? "DIBATALKAN — dokumen ini tidak berlaku." : null, order ? `PO kirim: ${order.number}` : null, d.note || null, ops ? order?.note : null].filter(Boolean).join("\n"),
        lines: (items.get(d.id) ?? []).map((l) => ({ quantity: l.qty, unit: l.unit, name: customerItemName(l.name) })),
        driverName: driver?.name ?? extDriver, plateNumber: vehicle?.plate ?? ext.plate, signerName: inv?.signer_name ?? null, signatureUrl: signatureUrl(signer?.signatureKey), isInternal: order?.isInternal, paid: inv?.status === "lunas",
      }}
    />
  );
}
