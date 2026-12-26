// Baca email: kepala (dari, kepada, tanggal), isi teks, versi HTML dalam bingkai terkunci, lampiran, balas.
import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { ActionButton } from "@/components/erp/ActionButton";
import { getDb, getEnv } from "@/db";
import { canUseBox, isMailOwner, requireMail } from "@/lib/mail/access";
import type { MailAttachment } from "@/lib/mail/store";
import { extractLinks, linkify } from "@/lib/mail/links";
import { fileNameFor, isCsv, isDocx, isImage, isPdf, isPreviewable, isSheet } from "@/lib/mail/files";
import { deleteMailForever, markUnread, moveMail, toggleStar } from "../actions";
import { ComposeForm } from "../ComposeForm";
import { DocxPreview } from "../DocxPreview";
import { MailNav } from "../MailNav";
import { PrintPdfButton } from "../PrintPdfButton";
import { SheetPreview } from "../SheetPreview";

export const metadata = { title: "Baca email" };

type Row = { spam_reason: string | null; id: string; mailbox: string; folder: string; from_addr: string; from_name: string; to_addrs: string; cc_addrs: string; subject: string; text_body: string; has_html: number; attachments: string; received_at: number; read_at: number | null; sent_by_name: string | null; starred: number };
const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default async function BacaEmail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ html?: string; lampiran?: string }> }) {
  const { user, boxes } = await requireMail();
  const { id } = await params;
  const sp = await searchParams;
  const db = await getDb();
  const m = await db.get<Row>(sql`select spam_reason, id, mailbox, folder, from_addr, from_name, to_addrs, cc_addrs, subject, text_body, has_html, attachments, received_at, read_at, sent_by_name, starred from mail_messages where id = ${id}`);
  if (!m || !canUseBox(boxes, m.mailbox)) notFound();
  if (!m.read_at) await db.run(sql`update mail_messages set read_at = unixepoch() where id = ${id}`);
  const atts = JSON.parse(m.attachments || "[]") as MailAttachment[];
  const env = await getEnv();
  const replyBoxes = boxes.filter((b) => b.address !== "lainnya");
  const fromBox = replyBoxes.find((b) => b.address === m.mailbox)?.address ?? replyBoxes[0]?.address ?? "";
  const sent = m.folder === "terkirim" || m.sent_by_name != null;
  // Email spam: tampilan HTML, pratinjau & unduh lampiran dikunci (hanya teks) supaya tautan / file berbahaya tidak terbuka.
  const spam = m.folder === "spam";
  const links = spam ? [] : extractLinks(m.text_body || "");
  const quoted = `\n\n\nPada ${new Date(m.received_at * 1000).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}, ${m.from_name || m.from_addr} menulis:\n${m.text_body.split("\n").slice(0, 60).map((l) => `> ${l}`).join("\n")}`;
  return (
    <div className="mail-wrap">
      <MailNav boxes={boxes} box={m.mailbox} folder={null} owner={isMailOwner(user)} />
      <section className="mail-main">
        <p className="small"><Link href={`/internal/email?kotak=${encodeURIComponent(m.mailbox)}&folder=${m.folder}`}>← Kembali</Link></p>
        <article className="mail-read">
          <h1>{m.subject || "(tanpa subjek)"}</h1>
          <dl className="mail-meta">
            <dt>Dari</dt><dd>{m.from_name ? `${m.from_name} <${m.from_addr}>` : m.from_addr}{m.sent_by_name && <span className="muted"> · dikirim oleh {m.sent_by_name}</span>}</dd>
            <dt>Kepada</dt><dd>{m.to_addrs}</dd>
            {m.cc_addrs && <><dt>Cc</dt><dd>{m.cc_addrs}</dd></>}
            <dt>Tanggal</dt><dd>{new Date(m.received_at * 1000).toLocaleString("id-ID", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Jakarta" })}</dd>
          </dl>
          <div className="mail-tools">
            {!sent && <a href="#balas" className="btn btn-primary btn-sm">↩ Balas</a>}
            <ActionButton action={toggleStar.bind(null, id)} label={m.starred ? "★ Ditandai" : "☆ Tandai"} className="btn btn-ghost btn-sm" />
            {m.folder !== "arsip" && <ActionButton action={moveMail.bind(null, id, "arsip")} label="Arsipkan" className="btn btn-ghost btn-sm" />}
            {m.folder !== "masuk" && m.folder !== "terkirim" && <ActionButton action={moveMail.bind(null, id, "masuk")} label={m.folder === "spam" ? "Bukan spam" : "Kembalikan"} confirmText={m.folder === "spam" ? "Yakin email ini aman? Email akan dipindah ke Kotak masuk." : undefined} className="btn btn-ghost btn-sm" />}
            {!sent && m.folder !== "spam" && <ActionButton action={moveMail.bind(null, id, "spam")} label="⚠️ Spam" className="btn btn-ghost btn-sm" />}
            {m.folder !== "sampah" && <ActionButton action={moveMail.bind(null, id, "sampah")} label="Sampah" className="btn btn-ghost btn-sm" />}
            {!sent && <ActionButton action={markUnread.bind(null, id)} label="Tandai belum dibaca" className="btn btn-ghost btn-sm" />}
            {m.folder === "sampah" && isMailOwner(user) && <ActionButton action={deleteMailForever.bind(null, id)} label="Hapus permanen" confirmText="Hapus email ini selamanya? Tidak bisa dikembalikan." className="btn btn-ghost btn-sm" />}
            {m.has_html && !spam ? (sp.html ? <Link href={`/internal/email/${id}`} className="btn btn-ghost btn-sm">Tampilan teks</Link> : <Link href={`/internal/email/${id}?html=1`} className="btn btn-ghost btn-sm">Tampilan asli (HTML)</Link>) : null}
          </div>
          {spam && (
            <div className="alert" role="alert" style={{ background: "#fde8e8", border: "2px solid #c0392b", color: "#7b1d1d", borderRadius: 8, padding: "10px 14px", margin: "10px 0" }}>
              <b>⚠️ Kemungkinan penipuan / spam.</b> Jangan klik tautan, jangan unduh lampiran, jangan balas dengan data apa pun.
              {m.spam_reason && <div className="small" style={{ marginTop: 4 }}>Alasan: {m.spam_reason}</div>}
            </div>
          )}
          {m.has_html && sp.html && !spam
            ? <iframe src={`/internal/email/isi/${id}`} sandbox="allow-popups allow-popups-to-escape-sandbox" title="Isi email (HTML)" className="mail-html" />
            : (
              <>
                {!spam && links.length > 0 && (
                  <div className="mail-links">
                    {links.map((l) => (
                      <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-sm" title={l.url}>
                        {l.label} ↗{l.label !== l.host && <span className="mail-link-host">{l.host}</span>}
                      </a>
                    ))}
                  </div>
                )}
                <div className="mail-body">{m.text_body ? (spam ? m.text_body : linkify(m.text_body)) : <i className="muted">(email kosong)</i>}</div>
              </>
            )}
          {atts.length > 0 && spam && <p className="small" style={{ color: "#7b1d1d" }}>📎 {atts.length} lampiran dikunci karena email ini spam: {atts.map((a) => fileNameFor(a.name, a.type)).join(", ")}</p>}
          {atts.length > 0 && !spam && (
            <>
              <ul className="mail-atts">
                {atts.map((a, i) => (
                  <li key={a.key} className="mail-att">
                    {isImage(a.type) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <a href={`/internal/email/berkas/${id}/${i}?lihat=1`} target="_blank" rel="noopener"><img src={`/internal/email/berkas/${id}/${i}?lihat=1`} alt={fileNameFor(a.name, a.type)} className="mail-att-thumb" /></a>
                    )}
                    <span className="mail-att-name">📎 {fileNameFor(a.name, a.type)} <span className="muted small">{size(a.size)}</span></span>
                    <span className="mail-att-act">
                      {(isPreviewable(a.type) || isSheet(a.name, a.type) || isDocx(a.name, a.type)) && <Link href={`/internal/email/${id}?lampiran=${i}#pratinjau`} className="btn btn-ghost btn-sm">Pratinjau</Link>}
                      {isPdf(a.type) && <PrintPdfButton src={`/internal/email/berkas/${id}/${i}?lihat=1`} />}
                      <a href={`/internal/email/berkas/${id}/${i}`} className="btn btn-ghost btn-sm">Unduh</a>
                    </span>
                  </li>
                ))}
              </ul>
              {sp.lampiran != null && atts[Number(sp.lampiran)] && !isPreviewable(atts[Number(sp.lampiran)].type) && (isSheet(atts[Number(sp.lampiran)].name, atts[Number(sp.lampiran)].type) || isDocx(atts[Number(sp.lampiran)].name, atts[Number(sp.lampiran)].type)) && (
                <section id="pratinjau" className="mail-preview">
                  <div className="mail-preview-head"><b>Pratinjau: {fileNameFor(atts[Number(sp.lampiran)].name, atts[Number(sp.lampiran)].type)}</b>
                    <a href={`/internal/email/berkas/${id}/${sp.lampiran}`} className="btn btn-ghost btn-sm">Unduh</a>
                    <Link href={`/internal/email/${id}`} className="btn btn-ghost btn-sm">Tutup</Link></div>
                  {isDocx(atts[Number(sp.lampiran)].name, atts[Number(sp.lampiran)].type)
                    ? <DocxPreview src={`/internal/email/berkas/${id}/${sp.lampiran}`} size={atts[Number(sp.lampiran)].size} />
                    : <SheetPreview src={`/internal/email/berkas/${id}/${sp.lampiran}`} csv={isCsv(atts[Number(sp.lampiran)].name, atts[Number(sp.lampiran)].type)} size={atts[Number(sp.lampiran)].size} />}
                </section>
              )}
              {sp.lampiran != null && atts[Number(sp.lampiran)] && isPreviewable(atts[Number(sp.lampiran)].type) && (
                <section id="pratinjau" className="mail-preview">
                  <div className="mail-preview-head"><b>Pratinjau: {fileNameFor(atts[Number(sp.lampiran)].name, atts[Number(sp.lampiran)].type)}</b>
                    <a href={`/internal/email/berkas/${id}/${sp.lampiran}?lihat=1`} target="_blank" rel="noopener" className="btn btn-ghost btn-sm">Buka di tab baru</a>
                    {isPdf(atts[Number(sp.lampiran)].type) && <PrintPdfButton src={`/internal/email/berkas/${id}/${sp.lampiran}?lihat=1`} />}
                    <Link href={`/internal/email/${id}`} className="btn btn-ghost btn-sm">Tutup</Link></div>
                  {isImage(atts[Number(sp.lampiran)].type)
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={`/internal/email/berkas/${id}/${sp.lampiran}?lihat=1`} alt="Pratinjau lampiran" style={{ maxWidth: "100%" }} />
                    : <iframe src={`/internal/email/berkas/${id}/${sp.lampiran}?lihat=1`} title="Pratinjau PDF" className="mail-preview-pdf" />}
                </section>
              )}
            </>
          )}
        </article>
        {!sent && !spam && replyBoxes.length > 0 && (
          <section id="balas" className="mail-reply">
            <h2>Balas</h2>
            <ComposeForm
              boxes={replyBoxes}
              sendReady={Boolean(env.EMAIL)}
              value={{ from: fromBox, to: m.from_addr, cc: "", subject: /^re:/i.test(m.subject) ? m.subject : `Re: ${m.subject}`, body: quoted, replyTo: id }}
            />
          </section>
        )}
      </section>
    </div>
  );
}
