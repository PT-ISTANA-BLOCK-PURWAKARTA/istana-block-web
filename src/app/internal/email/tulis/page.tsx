import { getEnv } from "@/db";
import { isMailOwner, requireMail } from "@/lib/mail/access";
import { ComposeForm } from "../ComposeForm";
import { MailNav } from "../MailNav";

export const metadata = { title: "Tulis email" };

export default async function TulisEmail({ searchParams }: { searchParams: Promise<{ dari?: string; ke?: string }> }) {
  const { user, boxes } = await requireMail();
  const sp = await searchParams;
  const mine = boxes.filter((b) => b.address !== "lainnya");
  const env = await getEnv();
  const from = mine.find((b) => b.address === sp.dari)?.address ?? mine[0]?.address ?? "";
  return (
    <div className="mail-wrap">
      <MailNav boxes={boxes} box={from || boxes[0]?.address || ""} folder={null} owner={isMailOwner(user)} />
      <section className="mail-main">
        <h1>Tulis email</h1>
        {mine.length ? <ComposeForm boxes={mine} sendReady={Boolean(env.EMAIL)} value={{ from, to: sp.ke ?? "", cc: "", subject: "", body: "", replyTo: "" }} /> : <p>Akun Anda belum diberi kotak surat untuk mengirim email.</p>}
      </section>
    </div>
  );
}
