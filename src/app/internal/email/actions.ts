"use server";

// Email @istanablock.com: kirim / balas (Cloudflare Email Service, binding EMAIL), pindah folder, kelola kotak surat (pemilik).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import type { FormState } from "@/components/admin/FormMessage";
import { getDb, getEnv } from "@/db";
import { guard, UserError } from "@/lib/erp/server";
import { canUseBox, isMailOwner, requireMail } from "@/lib/mail/access";
import { MAIL_DOMAIN, OTHER_BOX, type MailAttachment } from "@/lib/mail/store";

const PATH = "/internal/email";
const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const splitAddrs = (v: FormDataEntryValue | null) => String(v ?? "").split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);

export async function sendMail(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    const { user, boxes } = await requireMail();
    const from = String(form.get("from") ?? "");
    const box = boxes.find((b) => b.address === from && b.address !== OTHER_BOX);
    if (!box) throw new UserError("Pilih alamat pengirim (kotak surat Anda).");
    const to = splitAddrs(form.get("to")), cc = splitAddrs(form.get("cc"));
    if (!to.length) throw new UserError("Isi alamat tujuan (Kepada).");
    const bad = [...to, ...cc].find((a) => !EMAIL_RE.test(a));
    if (bad) throw new UserError(`Alamat email tidak valid: ${bad}`);
    if (to.length + cc.length > 50) throw new UserError("Maksimal 50 penerima.");
    const subject = String(form.get("subject") ?? "").trim().slice(0, 500);
    if (!subject) throw new UserError("Isi subjek.");
    const body = String(form.get("body") ?? "").trim();
    if (!body) throw new UserError("Isi pesan.");
    const env = await getEnv();
    if (!env.EMAIL) throw new UserError("Pengiriman email belum aktif: Email Sending di Cloudflare belum disambungkan (binding EMAIL). Email masuk tetap diterima.");
    const db = await getDb();
    // Balasan: ambil Message-ID email asal untuk In-Reply-To / References supaya tersusun satu percakapan di email penerima.
    const replyId = String(form.get("replyTo") ?? "");
    const orig = replyId ? await db.get<{ message_id: string | null; refs: string | null; mailbox: string }>(sql`select message_id, refs, mailbox from mail_messages where id = ${replyId}`) : undefined;
    if (orig && !canUseBox(boxes, orig.mailbox)) throw new UserError("Tidak boleh membalas email dari kotak surat ini.");
    const headers: Record<string, string> = {};
    if (orig?.message_id) {
      const mid = orig.message_id.startsWith("<") ? orig.message_id : `<${orig.message_id}>`;
      headers["In-Reply-To"] = mid;
      headers["References"] = [orig.refs, mid].filter(Boolean).join(" ").slice(-4000);
    }
    const full = box.signature ? `${body}\n\n--\n${box.signature}` : body;
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${esc(full).replace(/\n/g, "<br>")}</div>`;
    // Lampiran (maks. 10 MB total), disimpan juga di R2 untuk arsip Terkirim.
    const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.reduce((s, f) => s + f.size, 0) > 10 * 1024 * 1024) throw new UserError("Lampiran maksimal 10 MB.");
    const id = crypto.randomUUID();
    const attachments: MailAttachment[] = [];
    const sendAtt: Record<string, unknown>[] = [];
    for (const [i, f] of files.entries()) {
      const buf = await f.arrayBuffer();
      const key = `mail/${id}/${i}-${f.name.replace(/[^\w.\-]+/g, "_").slice(0, 80)}`;
      await env.MEDIA.put(key, buf, { httpMetadata: { contentType: f.type || "application/octet-stream" } });
      attachments.push({ name: f.name, type: f.type || "application/octet-stream", size: f.size, key });
      sendAtt.push({ content: buf, filename: f.name, type: f.type || "application/octet-stream", disposition: "attachment" });
    }
    let messageId: string;
    try {
      const r = await env.EMAIL.send({
        from: { email: box.address, name: box.name || "Istana Block Purwakarta" },
        to, ...(cc.length ? { cc } : {}), subject, text: full, html,
        ...(Object.keys(headers).length ? { headers } : {}), ...(sendAtt.length ? { attachments: sendAtt } : {}),
      });
      messageId = r.messageId;
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      const why: Record<string, string> = {
        E_SENDER_DOMAIN_NOT_AVAILABLE: "domain istanablock.com belum didaftarkan di Cloudflare Email Sending",
        E_RECIPIENT_PLAN_RESTRICTED: "paket Cloudflare Workers Free hanya boleh mengirim ke alamat terverifikasi — perlu Workers Paid",
        E_RECIPIENT_NOT_ALLOWED: "alamat tujuan belum diverifikasi di Cloudflare",
        E_DAILY_LIMIT_EXCEEDED: "batas kirim harian Cloudflare tercapai",
        E_RATE_LIMIT_EXCEEDED: "terlalu banyak kiriman, coba lagi sebentar",
      };
      throw new UserError(`Email tidak terkirim: ${why[code] ?? (e instanceof Error ? e.message : "kesalahan tidak dikenal")}.`);
    }
    await db.run(sql`insert into mail_messages (id, mailbox, folder, message_id, in_reply_to, refs, from_addr, from_name, to_addrs, cc_addrs, subject, text_body, has_html, snippet, attachments, size, read_at, sent_by, sent_by_name)
      values (${id}, ${box.address}, 'terkirim', ${messageId}, ${headers["In-Reply-To"] ?? null}, ${headers["References"] ?? null}, ${box.address}, ${box.name}, ${to.join(", ")}, ${cc.join(", ")}, ${subject}, ${full}, 0, ${full.replace(/\s+/g, " ").slice(0, 180)}, ${JSON.stringify(attachments)}, ${files.reduce((s, f) => s + f.size, 0) + full.length}, unixepoch(), ${user.id}, ${user.name})`);
    return { id, box: box.address };
  });
  if ("error" in res) return res;
  revalidatePath(PATH);
  redirect(`${PATH}?kotak=${encodeURIComponent(res.box)}&folder=terkirim&ok=terkirim`);
}

/** Pindah folder: masuk ↔ arsip ↔ sampah. */
export async function moveMail(id: string, folder: "masuk" | "arsip" | "sampah" | "spam") {
  const { boxes } = await requireMail();
  const db = await getDb();
  const m = await db.get<{ mailbox: string; sent_by: number | null }>(sql`select mailbox, sent_by from mail_messages where id = ${id}`);
  if (!m || !canUseBox(boxes, m.mailbox)) return { error: "Email tidak ditemukan." };
  // Email yang kita kirim kembali ke Terkirim bila "dikembalikan".
  const target = folder === "masuk" && m.sent_by != null ? "terkirim" : folder;
  // Tandai spam manual → alasan diisi; "Bukan spam" (dikembalikan) → alasan dihapus.
  if (folder === "spam") await db.run(sql`update mail_messages set folder = 'spam', spam_reason = coalesce(spam_reason, 'Ditandai spam secara manual') where id = ${id}`);
  else await db.run(sql`update mail_messages set folder = ${target}${folder === "masuk" ? sql`, spam_reason = null` : sql``} where id = ${id}`);
  revalidatePath(PATH);
  return { ok: folder === "sampah" ? "Dipindah ke Sampah." : folder === "arsip" ? "Diarsipkan." : folder === "spam" ? "Dipindah ke Spam." : "Dikembalikan ke Kotak masuk." };
}

/** Tandai / hapus tanda (bintang) satu email. */
export async function toggleStar(id: string) {
  const { boxes } = await requireMail();
  const db = await getDb();
  const m = await db.get<{ mailbox: string; starred: number }>(sql`select mailbox, starred from mail_messages where id = ${id}`);
  if (!m || !canUseBox(boxes, m.mailbox)) return { error: "Email tidak ditemukan." };
  await db.run(sql`update mail_messages set starred = ${m.starred ? 0 : 1} where id = ${id}`);
  revalidatePath(PATH);
  return { ok: m.starred ? "Tanda dihapus." : "Email ditandai." };
}

export async function markUnread(id: string) {
  const { boxes } = await requireMail();
  const db = await getDb();
  const m = await db.get<{ mailbox: string }>(sql`select mailbox from mail_messages where id = ${id}`);
  if (!m || !canUseBox(boxes, m.mailbox)) return { error: "Email tidak ditemukan." };
  await db.run(sql`update mail_messages set read_at = null where id = ${id}`);
  revalidatePath(PATH);
  return { ok: "Ditandai belum dibaca." };
}

/** Hapus permanen dari Sampah (email + lampiran di R2). Hanya pemilik. */
export async function deleteMailForever(id: string) {
  const { user, boxes } = await requireMail();
  if (!isMailOwner(user)) return { error: "Hanya pemilik yang boleh menghapus permanen." };
  const db = await getDb();
  const m = await db.get<{ folder: string; attachments: string; raw_key: string | null; mailbox: string }>(sql`select folder, attachments, raw_key, mailbox from mail_messages where id = ${id}`);
  if (!m || !canUseBox(boxes, m.mailbox)) return { error: "Email tidak ditemukan." };
  if (m.folder !== "sampah") return { error: "Hanya email di Sampah yang bisa dihapus permanen." };
  const env = await getEnv();
  const keys = [...(JSON.parse(m.attachments || "[]") as MailAttachment[]).map((a) => a.key), m.raw_key, `mail/${id}/isi.html`].filter(Boolean) as string[];
  await env.MEDIA.delete(keys);
  await db.run(sql`delete from mail_messages where id = ${id}`);
  revalidatePath(PATH);
  return { ok: "Dihapus permanen." };
}

// ---------------------------------------------------------------------------- kotak surat (pemilik)

async function owner() {
  const { user } = await requireMail();
  if (!isMailOwner(user)) throw new UserError("Hanya pemilik yang boleh mengatur kotak surat.");
  return user;
}

export async function saveMailbox(_prev: FormState, form: FormData): Promise<FormState> {
  const res = await guard(async () => {
    await owner();
    const local = String(form.get("local") ?? "").trim().toLowerCase().replace(/@.*$/, "");
    if (!/^[a-z0-9][a-z0-9._-]{0,40}$/.test(local)) throw new UserError("Nama alamat hanya huruf kecil, angka, titik, minus (mis. cs, info, lina).");
    const address = `${local}@${MAIL_DOMAIN}`;
    const name = String(form.get("name") ?? "").trim().slice(0, 120);
    const signature = String(form.get("signature") ?? "").trim().slice(0, 1000);
    const users = form.getAll("users").map(Number).filter((n) => Number.isInteger(n) && n > 0);
    const db = await getDb();
    await db.run(sql`insert into mail_boxes (address, name, signature) values (${address}, ${name}, ${signature}) on conflict(address) do update set name = excluded.name, signature = excluded.signature`);
    await db.run(sql`delete from mail_box_users where address = ${address}`);
    for (const u of users) await db.run(sql`insert or ignore into mail_box_users (address, user_id) values (${address}, ${u})`);
    // Email yang sudah masuk ke "lainnya" untuk alamat ini dipindah ke kotak barunya.
    await db.run(sql`update mail_messages set mailbox = ${address} where mailbox = ${OTHER_BOX} and (lower(to_addrs) like ${`%${address}%`} or lower(cc_addrs) like ${`%${address}%`})`);
    return { address };
  });
  if ("error" in res) return res;
  revalidatePath(PATH);
  redirect(`${PATH}/kotak?ok=${encodeURIComponent(res.address)}`);
}

export async function deleteMailbox(address: string) {
  const res = await guard(async () => {
    await owner();
    const db = await getDb();
    const n = await db.get<{ n: number }>(sql`select count(*) n from mail_messages where mailbox = ${address}`);
    if (Number(n?.n ?? 0) > 0) throw new UserError("Kotak surat ini masih berisi email — pindahkan/hapus emailnya dulu.");
    await db.run(sql`delete from mail_box_users where address = ${address}`);
    await db.run(sql`delete from mail_boxes where address = ${address}`);
    return { ok: "Kotak surat dihapus." };
  });
  revalidatePath(PATH);
  return res;
}
