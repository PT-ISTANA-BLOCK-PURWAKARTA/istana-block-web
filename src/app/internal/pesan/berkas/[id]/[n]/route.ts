// Berkas pesan tim: hanya anggota percakapan. Gambar & PDF bisa dilihat langsung, selebihnya diunduh.
import { getEnv } from "@/db";
import { getCurrentAdmin } from "@/lib/auth";
import { fileNameFor, isPreviewable } from "@/lib/mail/files";
import { messageFile } from "@/lib/team/server";

export async function GET(req: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  const me = await getCurrentAdmin();
  if (!me || me.mustChangePassword) return new Response("Tidak diizinkan", { status: 403 });
  const { id, n } = await params;
  const file = /^\d+$/.test(id) && /^\d$/.test(n) ? await messageFile(me.id, Number(id), Number(n)) : null;
  const obj = file && (await (await getEnv()).MEDIA.get(file.key));
  if (!file || !obj) return new Response("Not found", { status: 404 });
  const name = fileNameFor(file.name, file.type);
  const inline = new URL(req.url).searchParams.get("lihat") === "1" && isPreviewable(file.type);
  return new Response(obj.body as ReadableStream, {
    headers: {
      "content-type": file.type,
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "x-content-type-options": "nosniff",
      ...(inline ? { "content-security-policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; object-src 'self'" } : {}),
      "cache-control": "private, max-age=3600",
    },
  });
}
