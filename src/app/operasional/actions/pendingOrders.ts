"use server";

// Pending Order: kantor menandai invoice "Orderan selesai" (keluar dari Pending Order) atau mengembalikannya.
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb, schema } from "@/db";
import { requirePermWrite } from "@/lib/auth";
import { guard, UserError } from "@/lib/erp/server";
import { logActivity } from "@/lib/ops/activity";

export async function setOrderDone(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requirePermWrite("pesanan", "keuangan");
  const done = form.get("done") === "1";
  const res = await guard(async () => {
    const db = await getDb();
    const id = String(form.get("id") ?? "");
    const inv = await db.query.salesInvoices.findFirst({ where: eq(schema.salesInvoices.id, id) });
    if (!inv) throw new UserError("Invoice tidak ditemukan.");
    const note = String(form.get("note") ?? "").trim().slice(0, 300) || null;
    await db.update(schema.salesInvoices).set(done ? { orderDoneAt: new Date(), orderDoneByName: me.name, orderDoneNote: note } : { orderDoneAt: null, orderDoneByName: null, orderDoneNote: null }).where(eq(schema.salesInvoices.id, id));
    await logActivity(me, { action: done ? "pending_order.selesai" : "pending_order.kembali", label: done ? "Menandai orderan selesai" : "Mengembalikan ke Pending Order", summary: `${inv.number} · ${inv.customerName}` });
    return { number: inv.number };
  });
  if ("error" in res) return res;
  revalidatePath("/operasional/pending-order");
  return { ok: done ? `${res.number} ditandai orderan selesai.` : `${res.number} kembali ke Pending Order.` };
}
