"use server";

// Ubah surat jalan (Keuangan) — tanggal, catatan, jumlah & barang stok per baris (termasuk barang reject di katalog). 10/12/2026.
// Stok keluar dihitung ulang (repostDelivery); jumlah di invoice (Kirim ke-n) ikut disamakan.
// 19/12/2026 (sama dengan app kirim): surat jalan = tugas sopir — selama truk belum berangkat, sopir, kendaraan & alamat kirim (PO)
// juga diubah di sini; sopir baru / lama diberi tahu lewat push.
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
import { deliveryModeOf, PICKUP_TAG, RENTAL_TAG } from "@/lib/erp/deliveryMode";
import { notifyDriver } from "@/lib/ops/driverNotify";

export async function updateDeliveryNote(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const me = await requireModuleWrite("keuangan");
    const db = await getDb();
    const d = await db.query.deliveries.findFirst({ where: eq(schema.deliveries.id, String(form.get("id") ?? "")) });
    if (!d) throw new UserError("Surat jalan tidak ditemukan.");
    if (d.status === "batal") throw new UserError("Surat jalan batal tidak bisa diubah.");
    const date = requireDate(form.get("date"), "Tanggal surat jalan");
    // Penanda diambil tamu / sewa mobil di awal catatan tetap dijaga.
    const mode = deliveryModeOf(d.note);
    let note = String(form.get("note") ?? "").trim().slice(0, 1000);
    if (mode !== "kirim" && deliveryModeOf(note) !== mode) note = [mode === "ambil" ? PICKUP_TAG : RENTAL_TAG, note].filter(Boolean).join(" · ").slice(0, 1000);
    // Sopir, kendaraan & alamat: hanya surat jalan dikirim sopir kita yang belum berangkat (dijadwalkan / dimuat).
    const assignable = (d.status === "dijadwalkan" || d.status === "dimuat") && mode === "kirim";
    const wantAssign = assignable && form.has("driverId");
    const driverId = wantAssign ? String(form.get("driverId") ?? "") || null : d.driverId;
    const vehicleId = wantAssign ? String(form.get("vehicleId") ?? "") || null : d.vehicleId;
    const driverChanged = driverId !== d.driverId, vehicleChanged = vehicleId !== d.vehicleId;
    if (driverChanged && driverId) {
      const dr = await db.query.drivers.findFirst({ where: eq(schema.drivers.id, driverId) });
      if (!dr) throw new UserError("Sopir tidak ditemukan.");
      if (!dr.active) throw new UserError(`Sopir ${dr.name} sedang tidak tersedia (nonaktif). Pilih sopir lain.`);
    }
    if (vehicleChanged && vehicleId) {
      const v = await db.query.vehicles.findFirst({ where: eq(schema.vehicles.id, vehicleId) });
      if (!v) throw new UserError("Kendaraan tidak ditemukan.");
      if (!v.active) throw new UserError(`Kendaraan ${v.plate} sedang tidak aktif.`);
    }
    let orderPatch: { address: string; mapsUrl: string; siteContact: string; updatedAt: Date } | null = null;
    if (assignable && form.has("address")) {
      const order = await db.query.orders.findFirst({ where: eq(schema.orders.id, d.orderId) });
      const address = String(form.get("address") ?? "").trim().slice(0, 500);
      if (address.length < 5) throw new UserError("Isi alamat kirim (minimal 5 huruf) untuk sopir.");
      const mapsUrl = String(form.get("mapsUrl") ?? "").trim().slice(0, 500);
      if (mapsUrl && !/^https?:\/\//i.test(mapsUrl)) throw new UserError("Tautan peta harus diawali https://");
      const siteContact = String(form.get("siteContact") ?? "").trim().slice(0, 120);
      if (order && (address !== order.address || mapsUrl !== order.mapsUrl || siteContact !== order.siteContact)) orderPatch = { address, mapsUrl, siteContact, updatedAt: new Date() };
    }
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
      db.update(schema.deliveries).set({ date, note, ...(wantAssign ? { driverId, vehicleId } : {}), updatedAt: new Date() }).where(eq(schema.deliveries.id, d.id)),
      orderPatch ? db.update(schema.orders).set(orderPatch).where(eq(schema.orders.id, d.orderId)) : null,
      db.delete(schema.deliveryLines).where(eq(schema.deliveryLines.deliveryId, d.id)),
      ...insertMany(db, schema.deliveryLines, lines),
      db.insert(schema.deliveryHistory).values({ deliveryId: d.id, fromStatus: d.status, toStatus: d.status, changedBy: me.id, note: `Surat jalan diubah (${current.length} → ${lines.length} baris)${driverChanged || vehicleChanged ? " · sopir/armada diganti" : ""}${orderPatch ? " · alamat kirim diubah" : ""}` }),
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
    // Push ke sopir: tugas baru; sopir lama diberi tahu "dialihkan" (seperti ganti sopir dari Operasional).
    if (driverChanged && driverId) await notifyDriver(db, driverId, "baru", d.id);
    if (driverChanged && d.driverId) await notifyDriver(db, d.driverId, "dialihkan", d.id);
    await logActivity(me, { action: "keuangan.sj.ubah", label: "Mengubah surat jalan", summary: `${d.number}${driverChanged || vehicleChanged ? " · sopir/armada" : ""}${orderPatch ? " · alamat" : ""}` });
    return { id: d.id, invoiceId: inv?.id ?? null };
  });
  if ("error" in res) return res;
  revalidatePath(`/akuntansi/dokumen/surat-jalan/${res.id}`);
  if (res.invoiceId) revalidatePath(`/akuntansi/dokumen/invoice/${res.invoiceId}`);
  redirect(`/akuntansi/dokumen/surat-jalan/${res.id}?ok=ubah`);
}
