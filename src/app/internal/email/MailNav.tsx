import Link from "next/link";
import { Icon } from "@/components/panel/Icon";
import type { MailBox } from "@/lib/mail/access";

export const FOLDERS = [
  ["masuk", "Kotak masuk"],
  ["terkirim", "Terkirim"],
  ["ditandai", "★ Ditandai"],
  ["arsip", "Arsip"],
  ["spam", "⚠️ Spam"],
  ["sampah", "Sampah"],
] as const;
export type Folder = (typeof FOLDERS)[number][0];

/** Kolom kiri: tulis email, daftar kotak surat (jumlah belum dibaca), folder. */
export function MailNav({ boxes, box, folder, owner }: { boxes: MailBox[]; box: string; folder: Folder | null; owner: boolean }) {
  return (
    <aside className="mail-nav">
      <Link href={`/internal/email/tulis?dari=${encodeURIComponent(box)}`} className="btn btn-primary" style={{ width: "100%", justifyContent: "center" }}>
        <Icon name="mail" size={16} /> Tulis email
      </Link>
      <h2>Kotak surat</h2>
      <ul>
        {boxes.map((b) => (
          <li key={b.address}>
            <Link href={`/internal/email?kotak=${encodeURIComponent(b.address)}`} aria-current={b.address === box ? "page" : undefined}>
              <span>{b.address === "lainnya" ? b.name : b.address}</span>
              {b.unread > 0 && <b className="mail-badge">{b.unread}</b>}
            </Link>
          </li>
        ))}
      </ul>
      <h2>Folder</h2>
      <ul>
        {FOLDERS.map(([k, l]) => (
          <li key={k}>
            <Link href={`/internal/email?kotak=${encodeURIComponent(box)}&folder=${k}`} aria-current={k === folder ? "page" : undefined}>
              {l}
            </Link>
          </li>
        ))}
      </ul>
      {owner && (
        <p style={{ marginTop: 16 }}>
          <Link href="/internal/email/kotak" className="btn btn-ghost btn-sm" style={{ width: "100%", justifyContent: "center" }}>
            <Icon name="gear" size={15} /> Kelola kotak surat
          </Link>
        </p>
      )}
    </aside>
  );
}
