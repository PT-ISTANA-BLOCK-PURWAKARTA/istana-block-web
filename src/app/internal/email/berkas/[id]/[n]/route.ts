// Lampiran email (hanya pengguna yang boleh membuka kotak suratnya).
// Default: diunduh dengan nama yang dinormalkan + akhiran sesuai jenis (mis. ".pdf"), supaya bisa dibuka setelah diunduh.
// ?lihat=1: pratinjau langsung di peramban — hanya gambar (png/jpg/gif/webp) & PDF, dengan CSP sandbox; jenis lain tetap diunduh.
import { sql } from "drizzle-orm";
import { getDb, getEnv } from "@/db";
import { getCurrentAdmin } from "@/lib/auth";
import { canUseBox, mailboxesFor } from "@/lib/mail/access";
import { fileNameFor, isPreviewable } from "@/lib/mail/files";
import type { MailAttachment } from "@/lib/mail/store";

export async function GET(req: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  const me = await getCurrentAdmin();
  if (!me) return new Response("Tidak diizinkan", { status: 403 });
  const { id, n } = await params;
  const db = await getDb();
  const m = await db.get<{ mailbox: string; attachments: string; folder: string }>(sql`select mailbox, attachments, folder from mail_messages where id = ${id}`);
  if (!m || !canUseBox(await mailboxesFor(me), m.mailbox)) return new Response("Not found", { status: 404 });
  // Lampiran email spam dikunci (15/12/2026); tandai "Bukan spam" dulu bila memang aman.
  if (m.folder === "spam") return new Response("Lampiran email spam dikunci", { status: 403 });
  const att = (JSON.parse(m.attachments || "[]") as MailAttachment[])[Number(n)];
  if (!att) return new Response("Not found", { status: 404 });
  const obj = await (await getEnv()).MEDIA.get(att.key);
  if (!obj) return new Response("Not found", { status: 404 });
  const type = att.type || "application/octet-stream";
  const name = fileNameFor(att.name, type);
  const inline = new URL(req.url).searchParams.get("lihat") === "1" && isPreviewable(type);
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
  return new Response(obj.body as ReadableStream, {
    headers: {
      "content-type": type,
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "x-content-type-options": "nosniff",
      ...(inline ? { "content-security-policy": "sandbox; default-src 'none'; img-src 'self' data: blob:; style-src 'unsafe-inline'; object-src 'self'; plugin-types application/pdf" } : {}),
      "cache-control": "private, max-age=600",
    },
  });
}
