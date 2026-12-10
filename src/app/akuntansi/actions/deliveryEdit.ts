"use server";

// Ubah surat jalan (Keuangan) — tanggal, catatan, jumlah & barang stok per baris (termasuk barang reject di katalog). 10/12/2026.
// Stok keluar dihitung ulang (repostDelivery); jumlah di invoice (Kirim ke-n) ikut disamakan.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, inArray } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb, schema } from "@/db";
import { requireModuleWrite } from "@/lib/auth";
import { guard, insertMany, parseRows, requireDate, runBatch, UserError } from "@/lib/erp/server";
import { refreshOrderStatus, repostDelivery } from "@/lib/erp/ops";
import { logActivity } from "@/lib/ops/activity";
import { parseQty } from "@/lib/erp/util";

export async function updateDeliveryNote(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const me = await requireModuleWrite("keuangan");
    const db = await getDb();
    const d = await db.query.deliveries.findFirst({ where: eq(schema.deliveries.id, String(form.get("id") ?? "")) });
    if (!d) throw new UserError("Surat jalan tidak ditemukan.");
    if (d.status === "batal") throw new UserError("Surat jalan batal tidak bisa diubah.");
    const date = requireDate(form.get("date"), "Tanggal surat jalan");
    const note = String(form.get("note") ?? "").trim().slice(0, 1000);
    const rows = parseRows(form.get("lines")).map((r) => ({ id: String(r.id ?? ""), orderLineId: String(r.orderLineId ?? ""), itemId: String(r.itemId ?? ""), qty: parseQty(String(r.qty ?? "")) }));
    const current = await db.select().from(schema.deliveryLines).where(eq(schema.deliveryLines.deliveryId, d.id));
    const orderLines = await db.select().from(schema.orderLines).where(eq(schema.orderLines.orderId, d.orderId));
    const itemIds = [...new Set(rows.map((r) => r.itemId).filter(Boolean))];
    const catalog = itemIds.length ? await db.select({ id: schema.items.id }).from(schema.items).where(inArray(schema.items.id, itemIds)) : [];
    const known = new Set(catalog.map((i) => i.id));
    const lines = rows.filter((r) => r.qty > 1e-9).map((r) => {
      if (!orderLines.some((l) => l.id === r.orderLineId)) throw new UserError("Barang tidak ada di PO surat jalan ini.");
      if (!known.has(r.itemId)) throw new UserError("Pilih barang stok untuk setiap baris.");
      return { deliveryId: d.id, orderLineId: r.orderLineId, itemId: r.itemId, qty: r.qty };
    });
    if (!lines.length) throw new UserError("Isi jumlah minimal satu barang.");
    // Jumlah di invoice (shipments Kirim ke-n) ikut disamakan: index = urutan baris PO (sort).
    const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.orderId, d.orderId) });
    const ops: Parameters<typeof runBatch>[1] = [
      db.update(schema.deliveries).set({ date, note, updatedAt: new Date() }).where(eq(schema.deliveries.id, d.id)),
      db.delete(schema.deliveryLines).where(eq(schema.deliveryLines.deliveryId, d.id)),
      ...insertMany(db, schema.deliveryLines, lines),
      db.insert(schema.deliveryHistory).values({ deliveryId: d.id, fromStatus: d.status, toStatus: d.status, changedBy: me.id, note: `Surat jalan diubah (${current.length} → ${lines.length} baris)` }),
    ];
    if (inv) {
      const shipments = ((inv.shipments ?? []) as { deliveryId?: string; date?: string; items?: { index: number; quantity: number }[] }[]).map((s) => s.deliveryId !== d.id ? s : {
        ...s, date, items: lines.map((l) => ({ index: orderLines.find((o) => o.id === l.orderLineId)?.sort ?? 0, quantity: l.qty })),
      });
      ops.push(db.update(schema.salesInvoices).set({ shipments: shipments as never }).where(eq(schema.salesInvoices.id, inv.id)));
    }
    await runBatch(db, ops);
    await repostDelivery(db, d.id, me.id);
    await refreshOrderStatus(db, d.orderId);
    await logActivity(me, { action: "keuangan.sj.ubah", label: "Mengubah surat jalan", summary: d.number });
    return { id: d.id, invoiceId: inv?.id ?? null };
  });
  if ("error" in res) return res;
  revalidatePath(`/akuntansi/dokumen/surat-jalan/${res.id}`);
  if (res.invoiceId) revalidatePath(`/akuntansi/dokumen/invoice/${res.invoiceId}`);
  redirect(`/akuntansi/dokumen/surat-jalan/${res.id}?ok=ubah`);
}
