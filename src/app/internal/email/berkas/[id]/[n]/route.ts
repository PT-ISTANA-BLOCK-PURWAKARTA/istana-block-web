// Unduh lampiran email (hanya pengguna yang boleh membuka kotak suratnya). Selalu sebagai unduhan, bukan dibuka di tab.
import { sql } from "drizzle-orm";
import { getDb, getEnv } from "@/db";
import { getCurrentAdmin } from "@/lib/auth";
import { canUseBox, mailboxesFor } from "@/lib/mail/access";
import type { MailAttachment } from "@/lib/mail/store";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  const me = await getCurrentAdmin();
  if (!me) return new Response("Tidak diizinkan", { status: 403 });
  const { id, n } = await params;
  const db = await getDb();
  const m = await db.get<{ mailbox: string; attachments: string }>(sql`select mailbox, attachments from mail_messages where id = ${id}`);
  if (!m || !canUseBox(await mailboxesFor(me), m.mailbox)) return new Response("Not found", { status: 404 });
  const att = (JSON.parse(m.attachments || "[]") as MailAttachment[])[Number(n)];
  if (!att) return new Response("Not found", { status: 404 });
  const obj = await (await getEnv()).MEDIA.get(att.key);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(obj.body as ReadableStream, {
    headers: {
      "content-type": att.type || "application/octet-stream",
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(att.name)}`,
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=600",
    },
  });
}
