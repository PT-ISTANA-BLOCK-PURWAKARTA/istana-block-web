import "server-only";
import { and, inArray, ne } from "drizzle-orm";
import { schema } from "@/db";
import type { DB } from "@/lib/erp/server";

/** Invoice sudah pernah dikirim (surat jalan yang tidak batal / tidak dihapus): persetujuan kirim tanpa DP tidak ditanya lagi. */
export async function shippedBefore(db: DB, shipments: unknown): Promise<boolean> {
  const ids = ((shipments ?? []) as { deliveryId?: string }[]).flatMap((s) => (s.deliveryId ? [s.deliveryId] : []));
  if (!ids.length) return false;
  const rows = await db.select({ id: schema.deliveries.id }).from(schema.deliveries).where(and(inArray(schema.deliveries.id, ids), ne(schema.deliveries.status, "batal"))).limit(1);
  return rows.length > 0;
}
