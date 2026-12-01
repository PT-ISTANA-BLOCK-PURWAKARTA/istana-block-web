// Kelola kotak surat @istanablock.com (hanya pemilik): buat alamat, nama pengirim, tanda tangan email, akun yang boleh membuka.
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, sql } from "drizzle-orm";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { ActionButton } from "@/components/erp/ActionButton";
import { getDb, getEnv, schema } from "@/db";
import { isMailOwner, requireMail } from "@/lib/mail/access";
import { MAIL_DOMAIN } from "@/lib/mail/store";
import { deleteMailbox, saveMailbox } from "../actions";

export const metadata = { title: "Kelola kotak surat" };

export default async function KelolaKotak({ searchParams }: { searchParams: Promise<{ ubah?: string; ok?: string }> }) {
  const { user } = await requireMail();
  if (!isMailOwner(user)) notFound();
  const sp = await searchParams;
  const db = await getDb();
  const [boxes, links, users, counts] = await Promise.all([
    db.all<{ address: string; name: string; signature: string }>(sql`select address, name, signature from mail_boxes order by address`),
    db.all<{ address: string; user_id: number }>(sql`select address, user_id from mail_box_users`),
    db.select({ id: schema.users.id, name: schema.users.name, email: schema.users.email }).from(schema.users).orderBy(asc(schema.users.name)),
    db.all<{ mailbox: string; n: number }>(sql`select mailbox, count(*) n from mail_messages group by mailbox`),
  ]);
  const env = await getEnv();
  const editing = boxes.find((b) => b.address === sp.ubah);
  const usersOf = (a: string) => links.filter((l) => l.address === a).map((l) => l.user_id);
  const nameOf = (id: number) => users.find((u) => u.id === id)?.name ?? `#${id}`;
  const other = Number(counts.find((c) => c.mailbox === "lainnya")?.n ?? 0);
  return (
    <section style={{ maxWidth: 980 }}>
      <p className="small"><Link href="/internal/email">← Email</Link></p>
      <h1>Kelola kotak surat @{MAIL_DOMAIN}</h1>
      {sp.ok && <p className="alert alert-ok">Kotak surat {sp.ok} tersimpan.</p>}

      <div className="admin-card" style={{ marginBottom: 16 }}>
        <h2>Status layanan</h2>
        <ul className="small">
          <li><b>Email masuk</b>: diterima bila Cloudflare Email Routing domain {MAIL_DOMAIN} aktif dengan aturan <i>catch-all → Worker istana-block-web</i>. Email ke alamat yang belum dibuat di bawah tetap disimpan di <b>Alamat lain</b>{other ? ` (${other} email)` : ""}.</li>
          <li><b>Email keluar</b>: {env.EMAIL ? "binding EMAIL tersambung." : "belum aktif — perlu Cloudflare Email Sending (domain didaftarkan) dan binding EMAIL."} Mengirim ke alamat mana pun memerlukan paket Workers Paid.</li>
        </ul>
      </div>

      <div className="admin-table" style={{ marginBottom: 16 }}>
        <table>
          <thead><tr><th>Alamat</th><th>Nama pengirim</th><th>Akun yang boleh membuka</th><th className="num">Email</th><th /></tr></thead>
          <tbody>
            {boxes.map((b) => (
              <tr key={b.address}>
                <td><b>{b.address}</b></td>
                <td>{b.name || <span className="muted">-</span>}</td>
                <td className="small">{usersOf(b.address).map(nameOf).join(", ") || <span className="muted">hanya pemilik</span>}</td>
                <td className="num">{Number(counts.find((c) => c.mailbox === b.address)?.n ?? 0)}</td>
                <td className="nowrap small"><Link href={`?ubah=${encodeURIComponent(b.address)}`}>Ubah</Link> <ActionButton action={deleteMailbox.bind(null, b.address)} label="Hapus" confirmText={`Hapus kotak surat ${b.address}?`} className="link-btn" /></td>
              </tr>
            ))}
            {!boxes.length && <tr><td colSpan={5}>Belum ada kotak surat.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="admin-card">
        <h2>{editing ? `Ubah ${editing.address}` : "Kotak surat baru"}</h2>
        <ActionForm action={saveMailbox} className="form-grid" key={editing?.address ?? "baru"}>
          <div className="field">
            <label htmlFor="b-local">Alamat</label>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input id="b-local" name="local" defaultValue={editing?.address.split("@")[0] ?? ""} readOnly={Boolean(editing)} placeholder="cs, info, lina…" required style={{ maxWidth: 200 }} />
              <span>@{MAIL_DOMAIN}</span>
            </div>
          </div>
          <div className="field"><label htmlFor="b-name">Nama pengirim</label><input id="b-name" name="name" defaultValue={editing?.name ?? ""} placeholder="mis. Customer Service Istana Block" maxLength={120} /></div>
          <div className="field full"><label htmlFor="b-sig">Tanda tangan email (ditambahkan di bawah setiap email keluar)</label><textarea id="b-sig" name="signature" rows={4} defaultValue={editing?.signature ?? "PT. Istana Block Purwakarta\nJl. Terusan Kapten Halim No. 121, Purwakarta"} /></div>
          <fieldset className="field full">
            <legend>Akun yang boleh membuka (pemilik selalu bisa)</legend>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 4 }}>
              {users.filter((u) => u.email).map((u) => (
                <label key={u.id} className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input type="checkbox" name="users" value={u.id} defaultChecked={editing ? usersOf(editing.address).includes(u.id) : false} /> {u.name}
                </label>
              ))}
            </div>
            <p className="small muted">Hanya akun yang masuk dengan email/password yang bisa membuka Email.</p>
          </fieldset>
          <div className="field full" style={{ display: "flex", gap: 8 }}>
            <SubmitButton className="btn btn-primary btn-sm" pendingText="Menyimpan…">Simpan kotak surat</SubmitButton>
            {editing && <Link href="/internal/email/kotak" className="btn btn-ghost btn-sm">Batal</Link>}
          </div>
        </ActionForm>
      </div>
    </section>
  );
}
