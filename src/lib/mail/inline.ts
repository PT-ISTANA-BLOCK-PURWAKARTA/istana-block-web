// Foto di dalam isi email (permintaan pemilik 14/12/2026). Email HTML sering menyisipkan gambar sebagai bagian
// multipart/related dan merujuknya dengan `src="cid:..."`; peramban tidak mengenal alamat cid:, sehingga di
// "Tampilan asli (HTML)" gambar itu kosong. Saat isi dibuka, rujukan cid: diganti gambar data: dari lampiran yang
// sudah tersimpan di R2 (CSP bingkai mengizinkan data:). Email lama belum menyimpan Content-ID di daftar lampiran,
// jadi Content-ID dibaca ulang dari email asli (.eml) — urutan lampiran postal-mime sama dengan saat disimpan.
import PostalMime from "postal-mime";
import { isImage } from "./files";
import type { MailAttachment } from "./store";

const MAX_INLINE = 8 * 1024 * 1024; // gambar lebih besar dibiarkan (tetap bisa dilihat di daftar lampiran)

export const normCid = (s: string | undefined | null) => (s ?? "").trim().replace(/^<|>$/g, "").trim().toLowerCase();

function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Ganti `cid:` di HTML dengan gambar data:. Rujukan yang tak ditemukan dibiarkan apa adanya. */
export async function inlineCidImages(html: string, atts: MailAttachment[], rawKey: string | null, media: R2Bucket): Promise<string> {
  const wanted = new Set<string>();
  for (const m of html.matchAll(/cid:([^"'\s)>]+)/gi)) {
    let c = m[1];
    try { c = decodeURIComponent(c); } catch { /* biarkan */ }
    wanted.add(normCid(c));
  }
  if (!wanted.size) return html;

  let cids = atts.map((a) => normCid(a.cid));
  if (!cids.some(Boolean) && rawKey) {
    const raw = await media.get(rawKey);
    if (raw) {
      const mail = await PostalMime.parse(await raw.arrayBuffer());
      cids = (mail.attachments ?? []).map((a) => normCid(a.contentId));
    }
  }

  const data = new Map<string, string>();
  for (const [i, a] of atts.entries()) {
    const cid = cids[i];
    if (!cid || !wanted.has(cid) || data.has(cid) || !isImage(a.type) || a.size > MAX_INLINE) continue;
    const obj = await media.get(a.key);
    if (!obj) continue;
    data.set(cid, `data:${a.type.split(";")[0].trim()};base64,${toBase64(await obj.arrayBuffer())}`);
  }
  if (!data.size) return html;
  return html.replace(/cid:([^"'\s)>]+)/gi, (whole, c: string) => {
    let k = c;
    try { k = decodeURIComponent(k); } catch { /* biarkan */ }
    return data.get(normCid(k)) ?? whole;
  });
}
