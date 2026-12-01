// Isi HTML asli email, dibuka di <iframe sandbox> halaman baca. CSP sandbox: tanpa skrip, tanpa form, origin terpisah.
import { sql } from "drizzle-orm";
import { getDb, getEnv } from "@/db";
import { getCurrentAdmin } from "@/lib/auth";
import { canUseBox, mailboxesFor } from "@/lib/mail/access";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentAdmin();
  if (!me) return new Response("Tidak diizinkan", { status: 403 });
  const { id } = await params;
  const db = await getDb();
  const m = await db.get<{ mailbox: string }>(sql`select mailbox from mail_messages where id = ${id}`);
  if (!m || !canUseBox(await mailboxesFor(me), m.mailbox)) return new Response("Not found", { status: 404 });
  const obj = await (await getEnv()).MEDIA.get(`mail/${id}/isi.html`);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(obj.body as ReadableStream, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "sandbox; default-src 'none'; img-src * data: cid:; style-src 'unsafe-inline' *; font-src * data:",
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=600",
      "referrer-policy": "no-referrer",
    },
  });
}
