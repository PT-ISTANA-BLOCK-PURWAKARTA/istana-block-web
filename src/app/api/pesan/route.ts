import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb, getEnv } from "@/db";
import { getCurrentAdmin } from "@/lib/auth";
import { UserError } from "@/lib/erp/server";
import { deleteImage, saveFile, UploadError } from "@/lib/media";
import { pushToUsers } from "@/lib/ops/push";
import { canCreateGroup, MAX_BODY, MAX_FILES, previewOf, taggedIds } from "@/lib/team/core";
import { addMessage, leaveGroup, markRead, openDirect, removeMessage, requireMember, roomMembers, saveGroup, teamFeed, teamPeople, teamRoomsOf, teamUnread } from "@/lib/team/server";
import { linkCard, searchDocs } from "@/lib/team/docs";
import type { TeamFile } from "@/db/schema";

export const dynamic = "force-dynamic";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const int = (v: unknown) => (Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : 0);

async function user() {
  const me = await getCurrentAdmin();
  return me && !me.mustChangePassword ? me : null;
}

async function run(fn: () => Promise<Response>) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof UserError || e instanceof UploadError) return json(400, { ok: false, error: e.message });
    console.error("[pesan]", e);
    return json(500, { ok: false, error: "Server sedang bermasalah. Coba lagi." });
  }
}

/** ?hitung=1 → angka menu; ?kartu=/alamat → kartu tautan; ?dokumen=uji&cari= → pilihan dokumen; ?tujuan=1 → grup & orang tujuan berbagi; selain itu daftar percakapan + isi ?ruang (sejak ?sejak, atau sebelum ?sebelum). */
export async function GET(req: Request) {
  const me = await user();
  if (!me) return json(401, { ok: false, error: "Sesi berakhir. Masuk lagi." });
  const q = new URL(req.url).searchParams;
  return run(async () => {
    if (q.has("hitung")) return json(200, { ok: true, n: await teamUnread(me.id) });
    if (q.has("tujuan")) {
      const [rooms, people] = await Promise.all([teamRoomsOf(me.id), teamPeople()]);
      return json(200, { ok: true, rooms, people: people.filter((p) => p.id !== me.id) });
    }
    if (q.has("kartu")) return json(200, { ok: true, card: await linkCard(me.roles, q.get("kartu") ?? "") });
    if (q.has("dokumen")) return json(200, { ok: true, items: await searchDocs(me.roles, q.get("dokumen") ?? "", (q.get("cari") ?? "").slice(0, 80)) });
    return json(200, { ok: true, ...(await teamFeed(me.id, q.get("ruang"), int(q.get("sejak")), int(q.get("sebelum")))) });
  });
}

/** FormData = kirim pesan; JSON = baca / hapus / pribadi / grup / keluar. */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== (req.headers.get("host") ?? new URL(req.url).host)) return json(403, { ok: false, error: "Asal permintaan tidak dikenal." });
  const me = await user();
  if (!me) return json(401, { ok: false, error: "Sesi berakhir. Masuk lagi." });
  return run(async () => {
    if (!(req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
      const b = (await req.json().catch(() => ({}))) as { act?: string; ruang?: string; id?: number; nama?: string; anggota?: number[] };
      const room = String(b.ruang ?? "");
      switch (b.act) {
        case "baca": await markRead(me.id, room, int(b.id)); return json(200, { ok: true });
        case "hapus": for (const key of await removeMessage(me.id, int(b.id))) await deleteImage(key); return json(200, { ok: true });
        case "pribadi": return json(200, { ok: true, ruang: await openDirect(me.id, int(b.id)) });
        case "keluar": await leaveGroup(me.id, room); return json(200, { ok: true });
        case "grup": {
          if (!room && !canCreateGroup(me.roles)) throw new UserError("Akun Anda belum bisa membuat grup. Minta kantor membuatkannya.");
          const ids = Array.isArray(b.anggota) ? b.anggota.map(int).filter(Boolean).slice(0, 300) : [];
          return json(200, { ok: true, ruang: await saveGroup({ id: me.id, owner: me.roles.includes("owner") }, room || null, String(b.nama ?? ""), ids) });
        }
      }
      return json(400, { ok: false, error: "Permintaan tidak dikenal." });
    }

    const form = await req.formData();
    const roomId = String(form.get("ruang") ?? "");
    const body = String(form.get("isi") ?? "").replace(/\r\n/g, "\n").trim();
    const nonce = String(form.get("kode") ?? "");
    const uploads = form.getAll("berkas").filter((f): f is File => typeof f !== "string" && f.size > 0);
    if (!/^[\w-]{8,64}$/.test(nonce)) throw new UserError("Kiriman tidak lengkap. Muat ulang halaman.");
    if (!body && !uploads.length) throw new UserError("Tulis pesan atau lampirkan berkas.");
    if (body.length > MAX_BODY) throw new UserError(`Pesan terlalu panjang (maksimal ${MAX_BODY} huruf).`);
    if (uploads.length > MAX_FILES) throw new UserError(`Maksimal ${MAX_FILES} berkas per pesan.`);
    const { room } = await requireMember(roomId, me.id);
    const files: TeamFile[] = [];
    for (const f of uploads) {
      const s = await saveFile(f, "pesan");
      if (s) files.push({ key: s.key, name: s.name.slice(0, 160), type: s.contentType, size: s.size });
    }
    const { message, fresh } = await addMessage(me.id, roomId, body, files, nonce);
    if (!fresh) for (const f of files) await deleteImage(f.key); // kiriman ulang: berkas pertama sudah tersimpan
    if (fresh) {
      const notify = (async () => {
        const [db, env, to] = await Promise.all([getDb(), getEnv(), roomMembers(roomId, me.id)]);
        const text = previewOf(body, files.length, false);
        const group = room.kind === "grup";
        const send = (ids: number[], title: string) => pushToUsers(db, env, ids, { title, body: group ? `${me.name}: ${text}` : text, url: `/internal/pesan?r=${roomId}`, tag: `pesan-${roomId}` });
        const tagged = group ? taggedIds(body, to) : [];
        await send(tagged, `${me.name} menandai Anda · ${room.name}`);
        await send(to.map((u) => u.id).filter((id) => !tagged.includes(id)), group ? room.name : me.name);
      })().catch((e) => console.error("[pesan] notifikasi:", e));
      // Pengirim tidak menunggu notifikasi selesai terkirim.
      const { ctx } = await getCloudflareContext({ async: true });
      ctx.waitUntil(notify);
    }
    return json(200, { ok: true, message });
  });
}
