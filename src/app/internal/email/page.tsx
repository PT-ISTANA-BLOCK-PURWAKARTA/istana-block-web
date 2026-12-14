// Email @istanablock.com — kotak masuk (permintaan pemilik 01/12/2026: cs@ dulu di Domainesia, kini di aplikasi).
import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { isMailOwner, requireMail } from "@/lib/mail/access";
import { ActionButton } from "@/components/erp/ActionButton";
import { toggleStar } from "./actions";
import { FOLDERS, MailNav, type Folder } from "./MailNav";
import { RefreshButton } from "./RefreshButton";

export const metadata = { title: "Kotak masuk" };

const when = (s: number) => {
  const d = new Date(s * 1000);
  const today = new Date().toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" }) === d.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" });
  return today ? d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }) : d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
};

export default async function Kotak({ searchParams }: { searchParams: Promise<{ kotak?: string; folder?: string; q?: string; ok?: string }> }) {
  const { user, boxes } = await requireMail();
  const sp = await searchParams;
  const owner = isMailOwner(user);
  if (!boxes.length) {
    return (
      <section className="admin-card" style={{ maxWidth: 640 }}>
        <h1>Email @istanablock.com</h1>
        <p>Akun Anda belum diberi kotak surat. Minta pemilik menambahkan Anda di <b>Kelola kotak surat</b>.</p>
      </section>
    );
  }
  const box = boxes.find((b) => b.address === sp.kotak)?.address ?? boxes[0].address;
  const folder: Folder = (FOLDERS.map((f) => f[0]) as string[]).includes(sp.folder ?? "") ? (sp.folder as Folder) : "masuk";
  const q = (sp.q ?? "").trim();
  const db = await getDb();
  const like = `%${q.toLowerCase()}%`;
  const rows = await db.all<{ id: string; from_addr: string; from_name: string; to_addrs: string; subject: string; snippet: string; received_at: number; read_at: number | null; attachments: string; starred: number }>(
    q
      ? sql`select id, from_addr, from_name, to_addrs, subject, snippet, received_at, read_at, attachments, starred from mail_messages where mailbox = ${box} and ${folder === "ditandai" ? sql`starred = 1 and folder <> 'sampah'` : sql`folder = ${folder}`} and (lower(subject) like ${like} or lower(from_addr) like ${like} or lower(from_name) like ${like} or lower(text_body) like ${like}) order by received_at desc limit 300`
      : sql`select id, from_addr, from_name, to_addrs, subject, snippet, received_at, read_at, attachments, starred from mail_messages where mailbox = ${box} and ${folder === "ditandai" ? sql`starred = 1 and folder <> 'sampah'` : sql`folder = ${folder}`} order by received_at desc limit 300`,
  );
  const label = FOLDERS.find((f) => f[0] === folder)![1];
  return (
    <div className="mail-wrap">
      <MailNav boxes={boxes} box={box} folder={folder} owner={owner} />
      <section className="mail-main">
        <header className="mail-head">
          <div>
            <h1>{label}</h1>
            <p className="small muted">{box === "lainnya" ? "Email ke alamat @istanablock.com yang belum dibuat kotak suratnya" : box}</p>
          </div>
          <form method="get" className="mail-search">
            <input type="hidden" name="kotak" value={box} />
            <input type="hidden" name="folder" value={folder} />
            <input name="q" defaultValue={q} placeholder="Cari pengirim, subjek, isi…" aria-label="Cari email" />
            <button className="btn btn-ghost btn-sm">Cari</button>
            <RefreshButton />
          </form>
        </header>
        {sp.ok === "terkirim" && <p className="alert alert-ok">Email terkirim.</p>}
        <ul className="mail-list">
          {rows.map((m) => {
            const att = (JSON.parse(m.attachments || "[]") as unknown[]).length;
            const who = folder === "terkirim" ? `Kepada: ${m.to_addrs}` : m.from_name || m.from_addr;
            return (
              <li key={m.id} className={`${m.read_at ? "" : "is-unread"}${m.starred ? " is-starred" : ""}`}>
                <span className="mail-star"><ActionButton action={toggleStar.bind(null, m.id)} label={m.starred ? "★" : "☆"} className="link-btn" /></span>
                <Link href={`/internal/email/${m.id}`}>
                  <span className="mail-who">{who}</span>
                  <span className="mail-subj"><b>{m.subject || "(tanpa subjek)"}</b> <span className="muted">— {m.snippet}</span></span>
                  <span className="mail-when">{att > 0 && <span title={`${att} lampiran`}>📎 </span>}{when(m.received_at)}</span>
                </Link>
              </li>
            );
          })}
          {!rows.length && <li className="mail-empty">{q ? "Tidak ada email yang cocok." : "Belum ada email di folder ini."}</li>}
        </ul>
      </section>
    </div>
  );
}
