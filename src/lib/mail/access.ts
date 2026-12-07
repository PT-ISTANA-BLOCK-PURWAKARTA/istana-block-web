// Siapa boleh membuka kotak surat mana (keputusan pemilik 07/12/2026): setiap kotak HANYA untuk akun yang ditugaskan
// (mail_box_users) — super admin pun tidak membaca kotak orang lain. Kotak "lainnya" (alamat yang belum dibuat, belum
// punya pemilik) hanya untuk super admin, yang juga tetap mengatur alamat & penugasan di Kelola kotak surat.
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { OTHER_BOX } from "./store";

export type MailBox = { address: string; name: string; signature: string; unread: number };

export const isMailOwner = (u: Pick<CurrentUser, "roles">) => u.roles.includes("owner");

export async function mailboxesFor(user: CurrentUser): Promise<MailBox[]> {
  const db = await getDb();
  const rows = await db.all<Omit<MailBox, "unread">>(sql`select b.address, b.name, b.signature from mail_boxes b join mail_box_users u on u.address = b.address where u.user_id = ${user.id} order by b.address`);
  const boxes = isMailOwner(user) ? [...rows, { address: OTHER_BOX, name: "Alamat lain (belum dibuat)", signature: "" }] : rows;
  const unread = await db.all<{ mailbox: string; n: number }>(sql`select mailbox, count(*) n from mail_messages where folder = 'masuk' and read_at is null group by mailbox`);
  return boxes.map((b) => ({ ...b, unread: Number(unread.find((u) => u.mailbox === b.address)?.n ?? 0) }));
}

/** Wajib login; kembalikan pengguna & kotak suratnya. Tanpa kotak surat (dan bukan pemilik) → ke portal. */
export async function requireMail() {
  const user = await requireUser();
  const boxes = await mailboxesFor(user);
  return { user, boxes };
}

export const canUseBox = (boxes: MailBox[], address: string) => boxes.some((b) => b.address === address);
