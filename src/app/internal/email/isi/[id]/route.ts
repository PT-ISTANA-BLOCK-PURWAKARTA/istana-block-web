// Isi HTML asli email, dibuka di <iframe sandbox> halaman baca. CSP sandbox: tanpa skrip, tanpa form, origin terpisah.
import { sql } from "drizzle-orm";
import { getDb, getEnv } from "@/db";
import { getCurrentAdmin } from "@/lib/auth";
import { canUseBox, mailboxesFor } from "@/lib/mail/access";
import { inlineCidImages } from "@/lib/mail/inline";
import type { MailAttachment } from "@/lib/mail/store";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentAdmin();
  if (!me) return new Response("Tidak diizinkan", { status: 403 });
  const { id } = await params;
  const db = await getDb();
  const m = await db.get<{ mailbox: string; attachments: string; raw_key: string | null; folder: string }>(sql`select mailbox, attachments, raw_key, folder from mail_messages where id = ${id}`);
  if (!m || !canUseBox(await mailboxesFor(me), m.mailbox)) return new Response("Not found", { status: 404 });
  if (m.folder === "spam") return new Response("Tampilan HTML email spam dikunci", { status: 403 });
  const media = (await getEnv()).MEDIA;
  const obj = await media.get(`mail/${id}/isi.html`);
  if (!obj) return new Response("Not found", { status: 404 });
  let html = await obj.text();
  // Foto yang disisipkan di isi (cid:) ditampilkan dari lampiran tersimpan; bila gagal, isi tetap tampil seperti semula.
  if (/cid:/i.test(html)) {
    try { html = await inlineCidImages(html, JSON.parse(m.attachments || "[]") as MailAttachment[], m.raw_key, media); } catch (e) { console.error("email cid", id, e); }
  }
  // Tautan dibuka di tab baru (bingkai tetap tanpa skrip).
  const base = '<base target="_blank">';
  html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (h) => h + base) : base + html;
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "sandbox allow-popups allow-popups-to-escape-sandbox; default-src 'none'; img-src * data: cid:; style-src 'unsafe-inline' *; font-src * data:",
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=600",
      "referrer-policy": "no-referrer",
    },
  });
}
