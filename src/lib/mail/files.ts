// Nama berkas & pratinjau lampiran email (permintaan pemilik 03/12/2026: lampiran "𝐃𝐞𝐧𝐢𝐭𝐚 𝐍𝐮𝐫 𝐇𝐨𝐞𝐫𝐢𝐚𝐡" tanpa .pdf
// terunduh tetapi tidak bisa dibuka). Huruf gaya Unicode dinormalkan (NFKC) dan akhiran ditambahkan dari jenis berkas.

const EXT: Record<string, string> = {
  "application/pdf": "pdf", "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "image/heic": "heic",
  "application/msword": "doc", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-powerpoint": "ppt", "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/zip": "zip", "application/x-rar-compressed": "rar", "text/plain": "txt", "text/csv": "csv", "video/mp4": "mp4", "audio/mpeg": "mp3",
};

/** Nama berkas yang aman diunduh: huruf gaya → huruf biasa, tanpa karakter terlarang, selalu berakhiran sesuai jenis. */
export function fileNameFor(name: string, type: string): string {
  let n = (name || "").normalize("NFKC").replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, " ").replace(/\s+/g, " ").trim();
  if (!n) n = "lampiran";
  const ext = EXT[(type || "").toLowerCase().split(";")[0].trim()];
  if (ext && !new RegExp(`\\.${ext}$`, "i").test(n) && !(ext === "jpg" && /\.jpe?g$/i.test(n))) n = `${n}.${ext}`;
  return n.slice(0, 180);
}

const INLINE = /^(image\/(png|jpeg|jpg|gif|webp)|application\/pdf)$/i;
/** Jenis yang boleh dibuka langsung (pratinjau) di peramban; lainnya selalu diunduh. */
export const isPreviewable = (type: string) => INLINE.test((type || "").split(";")[0].trim());
export const isImage = (type: string) => /^image\/(png|jpeg|jpg|gif|webp)$/i.test((type || "").split(";")[0].trim());
export const isPdf = (type: string) => /^application\/pdf$/i.test((type || "").split(";")[0].trim());

const SHEET_TYPES = /^(application\/vnd\.ms-excel(\.sheet\.macroenabled\.12)?|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|text\/csv)$/i;
/** Excel / CSV: dipratinjau sebagai tabel. Nama ikut dilihat karena sebagian pengirim memakai jenis umum (octet-stream). */
export const isSheet = (name: string, type: string) => SHEET_TYPES.test((type || "").split(";")[0].trim()) || /\.(xlsx|xlsm|xls|csv)$/i.test(fileNameFor(name, type));
export const isCsv = (name: string, type: string) => /\.csv$/i.test((name || "").normalize("NFKC").trim()) || /^text\/csv\b/i.test(type || "");

/** Word .docx (bukan .doc lama): dipratinjau di bingkai terkunci. */
export const isDocx = (name: string, type: string) => /\.docx$/i.test(fileNameFor(name, type)) || /\.docx$/i.test((name || "").normalize("NFKC").trim());
