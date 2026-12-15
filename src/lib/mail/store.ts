// Email @istanablock.com (permintaan pemilik 01/12/2026). Email masuk diterima Worker `email()` (Cloudflare Email Routing,
// catch-all) lalu disimpan: isi di D1 `mail_messages`, email asli (.eml) & lampiran di R2 MEDIA `mail/<id>/...`.
// Alamat tanpa kotak surat (belum dibuat pemilik) tetap disimpan di kotak "lainnya" yang hanya terlihat pemilik.
import PostalMime from "postal-mime";
import { fileNameFor } from "./files";
import { normCid } from "./inline";
import { SPAM_MIN, spamCheck } from "./spam";

export const MAIL_DOMAIN = "istanablock.com";
export const OTHER_BOX = "lainnya";
export type MailAttachment = { name: string; type: string; size: number; key: string; cid?: string };

type Env = { DB: D1Database; MEDIA: R2Bucket };
type Incoming = { from: string; to: string; raw: ReadableStream; rawSize: number; setReject(reason: string): void };

const clean = (s: string | undefined | null) => (s ?? "").replace(/\s+/g, " ").trim();
const addr = (a: { address?: string; name?: string } | undefined) => (a?.address ?? "").toLowerCase();
const list = (xs: { address?: string; name?: string }[] | undefined) => (xs ?? []).map((x) => (x.name ? `${x.name} <${x.address}>` : x.address ?? "")).filter(Boolean).join(", ");

/** Teks dari HTML (untuk email tanpa bagian teks): buang tag, rapikan spasi. */
export function htmlToText(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function storeInbound(message: Incoming, env: Env) {
  const raw = await new Response(message.raw).arrayBuffer();
  const mail = await PostalMime.parse(raw);
  const rcpt = message.to.toLowerCase();
  const box = await env.DB.prepare("select address from mail_boxes where address = ?").bind(rcpt).first<{ address: string }>();
  const id = crypto.randomUUID();
  const base = `mail/${id}`;
  await env.MEDIA.put(`${base}/asli.eml`, raw, { httpMetadata: { contentType: "message/rfc822" } });
  const attachments: MailAttachment[] = [];
  for (const [i, a] of (mail.attachments ?? []).entries()) {
    const content = typeof a.content === "string" ? new TextEncoder().encode(a.content) : a.content;
    const name = fileNameFor(clean(a.filename) || `lampiran-${i + 1}`, a.mimeType || "");
    const key = `${base}/${i}-${name.replace(/[^\w.\-]+/g, "_").slice(0, 80)}`;
    await env.MEDIA.put(key, content, { httpMetadata: { contentType: a.mimeType || "application/octet-stream" } });
    attachments.push({ name, type: a.mimeType || "application/octet-stream", size: (content as ArrayBuffer).byteLength ?? 0, key, ...(a.contentId ? { cid: normCid(a.contentId) } : {}) });
  }
  if (mail.html) await env.MEDIA.put(`${base}/isi.html`, mail.html, { httpMetadata: { contentType: "text/html; charset=utf-8" } });
  const text = (mail.text ?? "").trim() || (mail.html ? htmlToText(mail.html) : "");
  const refs = (mail.headers ?? []).find((h) => h.key === "references")?.value ?? "";
  // Penyaring spam / penipuan (15/12/2026): email mencurigakan langsung masuk folder Spam dengan alasannya.
  const authResults = (mail.headers ?? []).filter((h) => /authentication-results/i.test(h.key)).map((h) => h.value).join("\n");
  const spam = spamCheck({ fromAddr: addr(mail.from) || message.from.toLowerCase(), fromName: clean(mail.from?.name), subject: clean(mail.subject), text, html: mail.html ?? "", attachmentNames: attachments.map((a) => a.name), authResults });
  const isSpam = spam.score >= SPAM_MIN;
  await env.DB.prepare(
    `insert into mail_messages (id, mailbox, folder, message_id, in_reply_to, refs, from_addr, from_name, to_addrs, cc_addrs, subject, text_body, has_html, snippet, attachments, raw_key, size, spam_reason)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    id, box?.address ?? OTHER_BOX, isSpam ? "spam" : "masuk", mail.messageId ?? null, mail.inReplyTo ?? null, refs,
    addr(mail.from) || message.from.toLowerCase(), clean(mail.from?.name), list(mail.to) || rcpt, list(mail.cc),
    clean(mail.subject).slice(0, 500), text.slice(0, 200_000), mail.html ? 1 : 0, clean(text).slice(0, 180),
    JSON.stringify(attachments), `${base}/asli.eml`, message.rawSize, isSpam ? spam.reasons.join(" · ") : null,
  ).run();
}
