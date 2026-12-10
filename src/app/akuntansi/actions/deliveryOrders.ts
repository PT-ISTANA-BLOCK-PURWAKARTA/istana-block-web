"use server";

// DO (Delivery Order) toko / material, tempo (permintaan pemilik 10/12/2026). Ambil barang = surat jalan (ops_deliveries.do_id),
// alurnya sama dengan surat jalan dari invoice: PO pengiriman + surat jalan, stok keluar saat surat jalan dibuat.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, inArray, sql } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb, schema } from "@/db";
import type { DeliveryOrderLine } from "@/db/erp";
import { requireModuleWrite } from "@/lib/auth";
import { guard, insertMany, nextNumber, parseRows, requireDate, runBatch, UserError } from "@/lib/erp/server";
import { refreshOrderStatus, repostDelivery } from "@/lib/erp/ops";
import { logActivity } from "@/lib/ops/activity";
import { notificationOp } from "@/lib/ops/notify";
import { findCustomerByPhone, normPhone } from "@/lib/ops/orders";
import { hidePrices } from "@/lib/ops/shared/prices";
import { parseQty } from "@/lib/erp/util";

const BASE = "/akuntansi/dokumen/invoice/do";
const text = (form: FormData, key: string, max = 500) => String(form.get(key) ?? "").trim().slice(0, max);

async function nextDoNumber() {
  const db = await getDb();
  const r = await db.get<{ n: number }>(sql`select count(*) n from ops_delivery_orders`);
  let seq = (r?.n ?? 0) + 1;
  // Lanjut dari nomor terbesar (DO-IB-0001, DO-IB-0002, …).
  const last = await db.get<{ number: string }>(sql`select number from ops_delivery_orders order by number desc limit 1`);
  const m = last?.number.match(/(\d+)$/);
  if (m) seq = Math.max(seq, Number(m[1]) + 1);
  return `DO-IB-${String(seq).padStart(4, "0")}`;
}

export async function saveDeliveryOrder(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const me = await requireModuleWrite("keuangan");
    const db = await getDb();
    const id = text(form, "id", 60);
    const customerName = text(form, "customerName", 160);
    if (customerName.length < 2) throw new UserError("Isi nama toko / perusahaan.");
    const doDate = requireDate(form.get("doDate"), "Tanggal DO");
    const items: DeliveryOrderLine[] = parseRows(form.get("items"))
      .map((r) => ({ name: String(r.name ?? "").trim().slice(0, 200), unit: String(r.unit ?? "").trim().slice(0, 20) || "pcs", quantity: parseQty(String(r.quantity ?? "")), price: Math.round(parseQty(String(r.price ?? ""))), itemId: String(r.itemId ?? "") || undefined }))
      .filter((r) => r.name);
    const values = { doDate, customerName, customerPhone: text(form, "customerPhone", 60) || null, address: text(form, "address") || null, terms: text(form, "terms", 80) || "Tempo", note: text(form, "note", 1000) || null, items, updatedAt: new Date() };
    if (id) {
      await db.update(schema.deliveryOrders).set(values).where(eq(schema.deliveryOrders.id, id));
      await logActivity(me, { action: "keuangan.do.ubah", label: "Mengubah DO", summary: customerName });
      return { id };
    }
    const newId = crypto.randomUUID();
    const number = await nextDoNumber();
    await db.insert(schema.deliveryOrders).values({ id: newId, number, ...values, createdBy: me.id, createdByName: me.name });
    await logActivity(me, { action: "keuangan.do.buat", label: "Membuat DO", summary: `${number} · ${customerName}` });
    return { id: newId };
  });
  if ("error" in res) return res;
  revalidatePath(BASE);
  redirect(`${BASE}/${res.id}?ok=simpan`);
}

export async function setDeliveryOrderStatus(id: string, status: string): Promise<{ ok?: string; error?: string }> {
  return guard(async () => {
    await requireModuleWrite("keuangan");
    if (!["aktif", "selesai", "batal"].includes(status)) throw new UserError("Status tidak dikenal.");
    const db = await getDb();
    await db.update(schema.deliveryOrders).set({ status: status as "aktif", updatedAt: new Date() }).where(eq(schema.deliveryOrders.id, id));
    revalidatePath(`${BASE}/${id}`);
    return { ok: "Status DO diubah." };
  });
}

export async function deleteDeliveryOrder(id: string): Promise<{ ok?: string; error?: string }> {
  const res = await guard(async () => {
    const me = await requireModuleWrite("keuangan");
    const db = await getDb();
    const used = await db.get<{ id: string }>(sql`select id from ops_deliveries where do_id = ${id} limit 1`);
    if (used) throw new UserError("DO ini sudah punya surat jalan (log ambil barang) — keluarkan dulu surat jalannya, atau ubah status ke Batal.");
    await db.delete(schema.deliveryOrders).where(eq(schema.deliveryOrders.id, id));
    await logActivity(me, { action: "keuangan.do.hapus", label: "Menghapus DO", summary: id });
    return { ok: "deleted" };
  });
  if ("error" in res) return res;
  redirect(BASE);
}

/** Pindahkan surat jalan yang sudah ada ke DO (atau keluarkan: doId kosong). */
export async function moveDeliveriesToDo(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const me = await requireModuleWrite("keuangan");
    const db = await getDb();
    const doId = text(form, "doId", 60) || null;
    const back = text(form, "back", 60);
    const ids = form.getAll("deliveryId").map(String).filter(Boolean);
    if (!ids.length) throw new UserError("Pilih surat jalan.");
    await db.update(schema.deliveries).set({ doId }).where(inArray(schema.deliveries.id, ids));
    await logActivity(me, { action: "keuangan.do.pindah_sj", label: doId ? "Memindahkan surat jalan ke DO" : "Mengeluarkan surat jalan dari DO", summary: `${ids.length} surat jalan` });
    return { back: doId ?? back };
  });
  if ("error" in res) return res;
  revalidatePath(`${BASE}/${res.back}`);
  redirect(`${BASE}/${res.back}?ok=pindah`);
}

/** Ambil barang dari DO → PO pengiriman + surat jalan (dikirim = tugas sopir, atau diambil sendiri). Stok keluar saat dibuat. */
export async function createDoPickup(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const me = await requireModuleWrite("keuangan");
    const db = await getDb();
    const doRow = await db.query.deliveryOrders.findFirst({ where: eq(schema.deliveryOrders.id, text(form, "doId", 60)) });
    if (!doRow) throw new UserError("DO tidak ditemukan.");
    if (doRow.status !== "aktif") throw new UserError("DO sudah selesai / batal.");
    const date = requireDate(form.get("date"), "Tanggal surat jalan");
    const pickup = text(form, "mode", 10) === "ambil";
    const address = pickup ? (text(form, "address") || "Diambil di pabrik") : text(form, "address");
    if (!pickup && address.length < 5) throw new UserError("Isi alamat kirim (minimal 5 huruf) untuk sopir.");
    const note = hidePrices(text(form, "note", 1000)) ?? "";
    const catalog = await db.select().from(schema.items).where(eq(schema.items.active, true));
    const byId = new Map(catalog.map((i) => [i.id, i]));
    const rows = parseRows(form.get("lines")).map((r) => ({ index: Number(r.index), qty: parseQty(String(r.qty ?? "")), itemId: String(r.itemId ?? "") })).filter((r) => r.qty > 1e-9);
    if (!rows.length) throw new UserError("Isi jumlah barang yang diambil.");
    const orderId = crypto.randomUUID();
    const lines = rows.map((r) => {
      const line = doRow.items[r.index];
      const item = byId.get(r.itemId);
      if (!line) throw new UserError("Barang tidak ada di DO.");
      if (!item) throw new UserError(`Pilih barang stok untuk "${line.name}".`);
      return { id: crypto.randomUUID(), orderId, itemId: item.id, description: line.name.slice(0, 300), qty: r.qty, unit: line.unit || item.unit, price: line.price || 0, sort: r.index };
    });
    const phone = normPhone(doRow.customerPhone ?? "");
    let contactId = phone ? (await findCustomerByPhone(db, phone))?.id ?? null : null;
    if (!contactId) contactId = (await db.get<{ id: string }>(sql`select id from fin_contacts where active = 1 and kind <> 'pemasok' and lower(name) = ${doRow.customerName.toLowerCase()} limit 1`))?.id ?? null;
    const newContactId = contactId ? null : crypto.randomUUID();
    const poNumber = await nextNumber(db, "PO", date);
    const sjNumber = await nextNumber(db, "SJ", date);
    const deliveryId = crypto.randomUUID();
    const now = new Date();
    await runBatch(db, [
      newContactId ? db.insert(schema.contacts).values({ id: newContactId, kind: "pelanggan", name: doRow.customerName, phone, address: doRow.address ?? address }) : null,
      db.insert(schema.orders).values({
        id: orderId, number: poNumber, date, contactId: contactId ?? newContactId!, customerRef: "", project: "", address, mapsUrl: "", siteContact: text(form, "siteContact", 120) || doRow.customerPhone || "", requestedDate: date,
        status: "dikonfirmasi", note: `DO ${doRow.number}`, externalRef: doRow.number, paymentStatus: "tempo", createdBy: me.id,
      }),
      ...insertMany(db, schema.orderLines, lines),
      pickup
        ? db.insert(schema.deliveries).values({ id: deliveryId, number: sjNumber, orderId, date, status: "terkirim", doId: doRow.id, note: ["DIAMBIL", note].filter(Boolean).join(" · "), loadedAt: now, departedAt: now, arrivedAt: now, deliveredAt: now, receivedBy: text(form, "receivedBy", 120) || doRow.customerName, createdBy: me.id })
        : db.insert(schema.deliveries).values({ id: deliveryId, number: sjNumber, orderId, date, status: "dijadwalkan", doId: doRow.id, note, createdBy: me.id }),
      ...insertMany(db, schema.deliveryLines, lines.map((l) => ({ deliveryId, orderLineId: l.id, itemId: l.itemId, qty: l.qty }))),
      db.insert(schema.deliveryHistory).values({ deliveryId, fromStatus: null, toStatus: pickup ? "terkirim" : "dijadwalkan", changedBy: me.id, note: `${pickup ? "Diambil" : "Surat jalan dibuat"} dari ${doRow.number}` }),
      pickup ? null : notificationOp(db, "umum", deliveryId, "Surat jalan baru perlu ditugaskan sopir", `${sjNumber} · ${doRow.customerName} · ${doRow.number}`),
    ]);
    await repostDelivery(db, deliveryId, me.id);
    if (pickup) await refreshOrderStatus(db, orderId);
    await logActivity(me, { action: "keuangan.do.ambil", label: "Ambil barang dari DO", summary: `${sjNumber} dari ${doRow.number}` });
    return { id: deliveryId, doId: doRow.id };
  });
  if ("error" in res) return res;
  revalidatePath(`${BASE}/${res.doId}`);
  redirect(`/akuntansi/dokumen/surat-jalan/${res.id}?ok=1`);
}
