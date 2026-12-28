import "server-only";
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { UserError } from "@/lib/erp/server";
import { normalizeRoles, roleTitle, type Role } from "@/lib/roles";
import { PAGE, pairKey, previewOf, type Feed, type MessageView, type Person, type RoomView } from "./core";

const { teamRooms: R, teamMembers: M, teamMessages: T, users: U } = schema;
const sec = (d: Date) => Math.floor(d.getTime() / 1000);

/** Akun yang bisa masuk (punya password atau PIN). */
export async function teamPeople(): Promise<Person[]> {
  const db = await getDb();
  const rows = await db.select({ id: U.id, name: U.name, roles: U.roles, jobTitle: U.jobTitle }).from(U).where(or(isNotNull(U.passwordHash), isNotNull(U.pinHash))).orderBy(asc(U.name));
  return rows.map((u) => { const roles = normalizeRoles(u.roles); return { id: u.id, name: u.name, title: u.jobTitle || roleTitle(roles), roles }; });
}

/** Jumlah percakapan yang punya pesan belum dibaca (angka di menu). Satu kueri kecil; gagal = 0. */
export async function teamUnread(userId: number): Promise<number> {
  try {
    const db = await getDb();
    const [r] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(M).innerJoin(R, eq(R.id, M.roomId)).where(and(eq(M.userId, userId), gt(R.lastMessageId, M.lastReadId)));
    return r?.n ?? 0;
  } catch (e) {
    console.error("[pesan] hitung:", e);
    return 0;
  }
}

export async function teamRoomsOf(me: number): Promise<RoomView[]> {
  const db = await getDb();
  const rows = await db
    .select({
      id: R.id, kind: R.kind, name: R.name, createdBy: R.createdBy, lastAt: R.lastAt,
      body: T.body, files: T.files, lastBy: T.userId, deletedAt: T.deletedAt,
      otherId: sql<number | null>`case when ${R.kind} = 'pribadi' then (select o.user_id from team_members o where o.room_id = ${R.id} and o.user_id <> ${me} limit 1) end`,
      unread: sql<number>`(select count(*) from team_messages x where x.room_id = ${R.id} and x.id > ${M.lastReadId} and x.user_id <> ${me} and x.deleted_at is null)`.mapWith(Number),
    })
    .from(M).innerJoin(R, eq(R.id, M.roomId)).leftJoin(T, eq(T.id, R.lastMessageId))
    .where(eq(M.userId, me)).orderBy(desc(R.lastAt));
  return rows.map((r) => ({
    id: r.id, kind: r.kind, name: r.name, otherId: r.otherId, createdBy: r.createdBy, unread: r.unread, at: sec(r.lastAt),
    preview: r.body === null ? "" : previewOf(r.body, r.files?.length ?? 0, !!r.deletedAt), lastBy: r.lastBy,
  }));
}

export async function requireMember(roomId: string, me: number) {
  const db = await getDb();
  const [row] = await db.select({ room: R, lastReadId: M.lastReadId }).from(M).innerJoin(R, eq(R.id, M.roomId)).where(and(eq(M.roomId, roomId), eq(M.userId, me)));
  if (!row) throw new UserError("Percakapan tidak ditemukan atau Anda bukan anggotanya.");
  return row;
}

const view = (m: typeof T.$inferSelect): MessageView => ({
  id: m.id, userId: m.userId, body: m.deletedAt ? "" : m.body, at: sec(m.createdAt), deleted: !!m.deletedAt,
  files: m.deletedAt ? [] : m.files.map(({ name, type, size }) => ({ name, type, size })),
});

/** Isi percakapan: `after` = hanya yang baru; `before` = yang lebih lama; tanpa keduanya = 50 terakhir. */
export async function teamFeed(me: number, roomId: string | null, after: number, before: number): Promise<Feed> {
  const rooms = teamRoomsOf(me);
  if (!roomId) return { rooms: await rooms, messages: [], deleted: [], reads: {} };
  await requireMember(roomId, me);
  const db = await getDb();
  const list = after
    ? db.select().from(T).where(and(eq(T.roomId, roomId), gt(T.id, after))).orderBy(asc(T.id)).limit(200)
    : db.select().from(T).where(and(eq(T.roomId, roomId), before ? lt(T.id, before) : undefined)).orderBy(desc(T.id)).limit(PAGE);
  const [msgs, members, gone, roomList] = await Promise.all([
    list,
    db.select({ userId: M.userId, last: M.lastReadId }).from(M).where(eq(M.roomId, roomId)),
    // Pesan yang baru saja dihapus, supaya ikut hilang di layar yang sedang terbuka.
    after ? db.select({ id: T.id }).from(T).where(and(eq(T.roomId, roomId), gt(T.id, after - 300), gt(T.deletedAt, new Date(Date.now() - 15 * 60_000)))) : [],
    rooms,
  ]);
  return {
    rooms: roomList, messages: (after ? msgs : [...msgs].reverse()).map(view), deleted: gone.map((g) => g.id),
    reads: Object.fromEntries(members.map((m) => [m.userId, m.last])), ...(after ? {} : { more: msgs.length === PAGE }),
  };
}

export async function markRead(me: number, roomId: string, id: number) {
  const db = await getDb();
  await db.update(M).set({ lastReadId: sql`min(${id}, (select last_message_id from team_rooms where id = ${roomId}))` }).where(and(eq(M.roomId, roomId), eq(M.userId, me), lt(M.lastReadId, id)));
}

export async function openDirect(me: number, other: number): Promise<string> {
  if (other === me) throw new UserError("Pilih orang lain.");
  const db = await getDb();
  const target = await db.query.users.findFirst({ where: eq(U.id, other), columns: { id: true, passwordHash: true, pinHash: true } });
  if (!target || !(target.passwordHash || target.pinHash)) throw new UserError("Akun itu tidak aktif.");
  const key = pairKey(me, other);
  // Dua orang bisa saling membuka bersamaan: indeks unik pair_key memastikan hanya satu percakapan.
  await db.insert(R).values({ id: crypto.randomUUID(), kind: "pribadi", pairKey: key, createdBy: me, lastAt: new Date() }).onConflictDoNothing();
  const room = await db.query.teamRooms.findFirst({ where: eq(R.pairKey, key) });
  if (!room) throw new UserError("Percakapan gagal dibuat. Coba lagi.");
  await db.insert(M).values([{ roomId: room.id, userId: me }, { roomId: room.id, userId: other }]).onConflictDoNothing();
  return room.id;
}

/** Buat grup, atau ubah nama & anggotanya. Anggota baru melihat pesan lama, tetapi tidak dihitung "belum dibaca". */
export async function saveGroup(me: { id: number; owner: boolean }, roomId: string | null, name: string, ids: number[]): Promise<string> {
  const title = name.replace(/\s+/g, " ").trim().slice(0, 60);
  if (!title) throw new UserError("Isi nama grup.");
  const active = new Set((await teamPeople()).map((p) => p.id));
  const members = [...new Set(ids)].filter((i) => active.has(i) && i !== me.id);
  if (!members.length) throw new UserError("Pilih minimal satu anggota.");
  const db = await getDb();
  let last = 0;
  let id = roomId;
  if (id) {
    const { room } = await requireMember(id, me.id);
    if (room.kind !== "grup") throw new UserError("Hanya grup yang bisa diubah.");
    if (room.createdBy !== me.id && !me.owner) throw new UserError("Hanya pembuat grup atau pemilik yang bisa mengubahnya.");
    last = room.lastMessageId;
    await db.update(R).set({ name: title }).where(eq(R.id, id));
    const now = (await db.select({ u: M.userId }).from(M).where(eq(M.roomId, id))).map((x) => x.u);
    const out = now.filter((u) => u !== me.id && !members.includes(u));
    for (let i = 0; i < out.length; i += 90) await db.delete(M).where(and(eq(M.roomId, id), inArray(M.userId, out.slice(i, i + 90))));
  } else {
    id = crypto.randomUUID();
    await db.insert(R).values({ id, kind: "grup", name: title, createdBy: me.id, lastAt: new Date() });
  }
  const rows = [me.id, ...members].map((userId) => ({ roomId: id!, userId, lastReadId: last }));
  for (let i = 0; i < rows.length; i += 30) await db.insert(M).values(rows.slice(i, i + 30)).onConflictDoNothing();
  return id;
}

export async function leaveGroup(me: number, roomId: string) {
  const { room } = await requireMember(roomId, me);
  if (room.kind !== "grup") throw new UserError("Percakapan pribadi tidak bisa ditinggalkan.");
  const db = await getDb();
  await db.delete(M).where(and(eq(M.roomId, roomId), eq(M.userId, me)));
}

export async function roomMembers(roomId: string, except: number): Promise<{ id: number; name: string }[]> {
  const db = await getDb();
  return db.select({ id: U.id, name: U.name }).from(M).innerJoin(U, eq(U.id, M.userId)).where(and(eq(M.roomId, roomId), ne(M.userId, except)));
}

export async function addMessage(me: number, roomId: string, body: string, files: schema.TeamFile[], nonce: string): Promise<{ message: MessageView; fresh: boolean }> {
  const db = await getDb();
  const added = await db.insert(T).values({ roomId, userId: me, body, files, nonce }).onConflictDoNothing().returning();
  const row = added[0] ?? (await db.query.teamMessages.findFirst({ where: and(eq(T.userId, me), eq(T.nonce, nonce), eq(T.roomId, roomId)) }));
  if (!row) throw new UserError("Pesan gagal dikirim. Coba lagi.");
  await db.batch([
    db.update(R).set({ lastMessageId: row.id, lastAt: row.createdAt }).where(and(eq(R.id, roomId), lt(R.lastMessageId, row.id))),
    db.update(M).set({ lastReadId: row.id }).where(and(eq(M.roomId, roomId), eq(M.userId, me), lt(M.lastReadId, row.id))),
  ]);
  return { message: view(row), fresh: added.length > 0 };
}

/** Hapus pesan sendiri. Mengembalikan kunci berkas untuk dibuang dari R2. */
export async function removeMessage(me: number, id: number): Promise<string[]> {
  const db = await getDb();
  const [row] = await db.select().from(T).where(and(eq(T.id, id), eq(T.userId, me), isNull(T.deletedAt)));
  if (!row) throw new UserError("Pesan tidak ditemukan atau bukan milik Anda.");
  await requireMember(row.roomId, me);
  await db.update(T).set({ deletedAt: new Date(), body: "", files: [] }).where(eq(T.id, id));
  return row.files.map((f) => f.key);
}

/** Berkas pesan, hanya untuk anggota percakapannya. */
export async function messageFile(me: number, id: number, n: number) {
  const db = await getDb();
  const [row] = await db.select({ files: T.files }).from(T).innerJoin(M, and(eq(M.roomId, T.roomId), eq(M.userId, me))).where(and(eq(T.id, id), isNull(T.deletedAt)));
  return row?.files[n] ?? null;
}
