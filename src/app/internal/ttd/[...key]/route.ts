import { getEnv } from "@/db";
import { getCurrentAdmin } from "@/lib/auth";

// Gambar tanda tangan untuk dokumen cetak (invoice, surat jalan, penawaran, slip gaji) dan Pengguna & peran.
// Terbuka untuk semua akun internal yang sudah masuk (Keuangan, PIC U-Ditch, PIC Kendaraan, dll.) — bukan /media publik.
// /media hanya melayani gambar produk/artikel, jadi tanda tangan di sana tidak pernah tampil.
const FOLDERS = /^(ttd|signatures)\/[\w\-./]+$/;

export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const me = await getCurrentAdmin();
  if (!me) return new Response("Tidak diizinkan", { status: 403 });
  const { key } = await params;
  let path: string;
  try {
    path = key.map(decodeURIComponent).join("/");
  } catch {
    return new Response("Not found", { status: 404 });
  }
  if (!FOLDERS.test(path) || path.includes("..")) return new Response("Not found", { status: 404 });
  const env = await getEnv();
  const obj = await env.MEDIA.get(path);
  if (!obj) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("cache-control", "private, max-age=3600");
  headers.set("x-content-type-options", "nosniff");
  return new Response(obj.body as ReadableStream, { headers });
}
