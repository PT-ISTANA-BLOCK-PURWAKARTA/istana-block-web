// Cetak surat jalan kiriman yang PO-nya dibuat di app kirim (dibaca langsung dari sana), format Zahir: Lembar Asli + Copy, tanpa harga.
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { SuratJalanSheet } from "@/components/erp/SuratJalanSheet";
import { getDb, schema } from "@/db";
import { requireAnyModule } from "@/lib/auth";
import { can } from "@/lib/roles";
import { kopOf, noteLines } from "@/lib/erp/deliveryNote";
import { kirimInvoices, kirimNote } from "@/lib/erp/kirimTrips";
import { kirimNoteNumber } from "@/lib/erp/kirimMatch";
import { isServiceName } from "@/lib/erp/services";
import { hidePrices } from "@/lib/ops/shared/prices";
import { signatureUrl } from "@/lib/format";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Cetak surat jalan", robots: { index: false } };
export const dynamic = "force-dynamic";

const s = (v: unknown) => (v == null || v === "" ? null : String(v));

export default async function CetakSuratJalanKirim({ params }: { params: Promise<{ orderId: string }> }) {
  const me = await requireAnyModule("keuangan", "anak");
  const { orderId } = await params;
  if (!can(me.roles, "keuangan") && !can(me.roles, "jual") && !can(me.roles, "lihat_keuangan")) notFound();
  const d = await kirimNote(Number(orderId));
  if (!d || ["ud", "eib", "ibn"].includes(String(d.inv.issuer))) notFound();
  const { inv, saved, order } = d;
  const number = String(inv.number);
  const db = await getDb();
  const signerName = s(saved?.signerName) ?? s(inv.signerName);
  const [site, trips, signer] = await Promise.all([
    getSettings(),
    kirimInvoices([{ id: "x", number, customerName: String(inv.customerName) }]),
    signerName ? db.query.users.findFirst({ where: eq(schema.users.name, signerName) }) : undefined,
  ]);
  const trip = trips?.get("x")?.trips.find((t) => t.orderId === Number(orderId));
  const terms = !inv.paidAmount ? "Belum bayar" : /tunai/i.test(String(inv.paymentMethod ?? "")) ? "Cash/Tunai" : /transfer/i.test(String(inv.paymentMethod ?? "")) ? "Transfer" : inv.status === "lunas" ? "Lunas" : "DP";
  const note = saved ? s(saved.note) : hidePrices(s(order?.notes));
  return (
    <SuratJalanSheet
      kop={kopOf(String(inv.issuer), site)}
      back="/akuntansi/dokumen/invoice"
      printedBy={me.name}
      data={{
        issuer: String(inv.issuer), number: s(saved?.number) ?? kirimNoteNumber(number, d.no), poNumber: s(saved?.poNumber) ?? s(inv.poNumber) ?? d.shipment.poNumber, date: s(saved?.noteDate) ?? (d.date || new Date().toISOString().slice(0, 10)), terms: s(saved?.terms) ?? terms,
        reference: { label: "No Faktur", value: number },
        recipient: saved ? [s(saved.customerName), s(saved.customerPhone), s(saved.address)] : [s(inv.customerName), s(order?.recipientPhone) ?? s(inv.customerPhone), s(order?.address) ?? s(inv.customerAddress)],
        note: [order?.status === "cancelled" ? "DIBATALKAN — dokumen ini tidak berlaku." : null, `PO kirim: ${d.shipment.poNumber}`, note].filter(Boolean).join("\n"),
        lines: saved ? noteLines(JSON.parse(String(saved.items || "[]"))) : d.shipment.items.flatMap((r) => { const it = d.items[r.index]; return it && !isServiceName(it.name) ? [{ quantity: Number(r.quantity) || 0, unit: it.unit ?? "", name: it.name }] : []; }),
        driverName: s(saved?.driverName) ?? trip?.driver ?? null, plateNumber: s(saved?.plateNumber) ?? trip?.plate ?? null, signerName, signatureUrl: signatureUrl(signer?.signatureKey), isInternal: !!saved?.isInternal, paid: inv.status === "lunas",
      }}
    />
  );
}
