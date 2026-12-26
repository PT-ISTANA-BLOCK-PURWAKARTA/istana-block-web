import { sql } from "drizzle-orm";
import { getDb, getEnv } from "@/db";
import { isMailOwner, requireMail } from "@/lib/mail/access";
import { letterPdfName, purchaseLetterMail } from "@/lib/mail/purchaseLetterMail";
import { canPurchaseLetters, getPurchaseLetter } from "@/lib/ops/purchaseLetters";
import { getSettings } from "@/lib/settings";
import { ComposeForm, type AutoPdf } from "../ComposeForm";
import { MailNav } from "../MailNav";

export const metadata = { title: "Tulis email" };

/** Surat pesanan (?surat=id): subjek, isi, dan alamat pemasok dari kiriman surat pesanan terakhir ke pemasok yang sama. */
async function letterDraft(id: string, boxes: string[]) {
  const db = await getDb();
  const [l, site] = await Promise.all([getPurchaseLetter(db, id), getSettings()]);
  if (!l || l.status === "draft") return null;
  const last = boxes.length ? await db.get<{ to_addrs: string }>(sql`select m.to_addrs from mail_messages m join ops_purchase_letters p on m.subject like 'Surat Pesanan Barang No. ' || p.number || ' %'
    where m.sent_by is not null and lower(trim(p.supplier_name)) = lower(trim(${l.supplierName})) and m.mailbox in (${sql.join(boxes.map((b) => sql`${b}`), sql`, `)}) order by m.received_at desc limit 1`) : undefined;
  const pdf: AutoPdf = { url: `/akuntansi/cetak/surat-pesanan/${l.id}`, name: letterPdfName(l.number) };
  return { ...purchaseLetterMail(l, site.legal_name || site.company_name), to: last?.to_addrs ?? "", pdf, supplier: l.supplierName };
}

export default async function TulisEmail({ searchParams }: { searchParams: Promise<{ dari?: string; ke?: string; surat?: string }> }) {
  const { user, boxes } = await requireMail();
  const sp = await searchParams;
  const mine = boxes.filter((b) => b.address !== "lainnya");
  const env = await getEnv();
  const from = mine.find((b) => b.address === sp.dari)?.address ?? mine[0]?.address ?? "";
  const letter = sp.surat && canPurchaseLetters(user.roles) ? await letterDraft(sp.surat, mine.map((b) => b.address)) : null;
  return (
    <div className="mail-wrap">
      <MailNav boxes={boxes} box={from || boxes[0]?.address || ""} folder={null} owner={isMailOwner(user)} />
      <section className="mail-main">
        <h1>Tulis email</h1>
        {sp.surat && !letter && <p className="alert alert-warn">Surat pesanan tidak ditemukan, masih draft, atau bukan wewenang akun Anda.</p>}
        {letter && mine.length > 0 && !letter.to && <p className="alert alert-warn">Isi alamat email {letter.supplier} di kolom Kepada. Berikutnya alamat ini terisi otomatis.</p>}
        {mine.length ? <ComposeForm boxes={mine} sendReady={Boolean(env.EMAIL)} autoPdf={letter?.pdf} value={{ from, to: letter?.to || sp.ke || "", cc: "", subject: letter?.subject ?? "", body: letter?.body ?? "", replyTo: "" }} /> : <p>Akun Anda belum diberi kotak surat untuk mengirim email.</p>}
      </section>
    </div>
  );
}
