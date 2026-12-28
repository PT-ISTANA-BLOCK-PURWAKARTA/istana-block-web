// Aturan murni pesan internal tim: dipakai server dan klien (tanpa import server).
import type { Role } from "@/lib/roles";

export const MAX_BODY = 4000;
export const MAX_FILES = 5;
export const PAGE = 50;

export type Person = { id: number; name: string; title: string; roles: Role[] };
export type RoomView = {
  id: string; kind: "grup" | "pribadi"; name: string; otherId: number | null; createdBy: number;
  unread: number; at: number; preview: string; lastBy: number | null;
};
export type MessageView = { id: number; userId: number; body: string; at: number; deleted: boolean; files: { name: string; type: string; size: number }[] };
export type Feed = { rooms: RoomView[]; messages: MessageView[]; deleted: number[]; reads: Record<number, number>; more?: boolean };
export type CardView = { title: string; lines: string[] } | null;

export const pairKey = (a: number, b: number) => `${Math.min(a, b)}:${Math.max(a, b)}`;

/** Yang boleh membuat grup: kantor. Pesan pribadi terbuka untuk semua akun. */
export const canCreateGroup = (roles: readonly Role[]) => roles.some((r) => ["owner", "pimpinan", "operasional", "keuangan"].includes(r));

/** Saran grup awal; anggotanya diisi dari peran dan tetap bisa diubah sebelum disimpan. */
export const GROUP_TEMPLATES: { name: string; roles: Role[] | null }[] = [
  { name: "Semua tim", roles: null },
  { name: "Kantor", roles: ["owner", "pimpinan", "operasional", "keuangan", "web"] },
  { name: "Keuangan", roles: ["owner", "keuangan", "tutup_buku"] },
  { name: "QC & produksi", roles: ["owner", "qc", "qcbeton", "manajer_qc", "mandor"] },
  { name: "Gudang & lapangan", roles: ["owner", "operasional", "gudang", "satpam", "mandor"] },
  { name: "Pengiriman", roles: ["owner", "operasional", "sopir", "ekspedisi", "satpam"] },
];

export type Piece = { text: string; href?: string; internal?: boolean };

/** Pecah isi pesan menjadi teks & tautan http(s). Tautan ke aplikasi sendiri dibuka sebagai alamat internal. */
export function linkify(body: string, ownHosts: string[] = ["istanablock.com", "www.istanablock.com"]): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  for (const m of body.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    const raw = m[0].replace(/[.,;:!?)\]]+$/, "");
    let url: URL;
    try { url = new URL(raw); } catch { continue; }
    if (m.index > at) out.push({ text: body.slice(at, m.index) });
    const internal = ownHosts.includes(url.host);
    out.push({ text: raw, href: internal ? `${url.pathname}${url.search}${url.hash}` : url.href, internal });
    at = m.index + raw.length;
  }
  if (at < body.length) out.push({ text: body.slice(at) });
  return out;
}

export type DocType = "uji" | "invoice" | "form" | "pesanan" | "pengiriman";
export type DocItem = { href: string; title: string; note: string };
export const DOC_LABEL: Record<DocType, string> = { uji: "Uji tekan", invoice: "Invoice", form: "Form ISO", pesanan: "PO", pengiriman: "Surat jalan" };

const CARD: [DocType, RegExp][] = [
  ["pesanan", /^\/operasional\/pesanan\/((?!baru$|impor$)[\w-]{1,64})$/],
  ["pengiriman", /^\/operasional\/pengiriman\/((?!baru$)[\w-]{1,64})$/],
  ["invoice", /^\/akuntansi\/(?:dokumen|cetak)\/invoice\/((?!baru$|do$)[\w-]{1,64})$/],
  ["pengiriman", /^\/(?:akuntansi\/(?:dokumen|cetak)|operasional\/cetak)\/surat-jalan\/((?!baru$)[\w-]{1,64})$/],
  ["uji", /^\/operasional\/cetak\/qc\/uji-tekan\/([\w-]{1,64})$/],
];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Tautan dokumen yang tampil sebagai kartu ringkas: PO, surat jalan, invoice, uji tekan, form ISO (per periode). */
export function cardRef(href: string): { type: DocType; id: string; from?: string; to?: string } | null {
  const [path, query = ""] = href.split("#")[0].split("?");
  const clean = path.replace(/\/$/, "");
  if (clean === "/operasional/rekap-iso") {
    const q = new URLSearchParams(query);
    const id = q.get("form") ?? "", from = q.get("dari") ?? "", to = q.get("sampai") ?? "";
    return q.get("tab") === "form" && /^F-IB-\d\d$/.test(id) && DAY.test(from) && DAY.test(to) ? { type: "form", id, from, to } : null;
  }
  for (const [type, re] of CARD) { const m = re.exec(clean); if (m) return { type, id: m[1] }; }
  return null;
}

const PAGE_TITLE: [string, RegExp][] = [
  ["Laporan insiden (F-IB-18)", /^\/operasional\/cetak\/insiden\/[\w-]+$/],
  ["Surat pesanan barang", /^\/(?:operasional|akuntansi)\/cetak\/surat-pesanan\/[\w-]+$/],
  ["Uji lumpur pasir", /^\/operasional\/cetak\/uji-pasir\/[\w-]+$/],
  ["Mix desain harian", /^\/operasional\/cetak\/qc\/mix$/],
  ["Laporan ketidaksesuaian produksi", /^\/operasional\/cetak\/ketidaksesuaian-produksi$/],
  ["Spesifikasi & berat produk", /^\/operasional\/cetak\/spesifikasi-produk$/],
  ["Surat penawaran", /^\/akuntansi\/(?:dokumen|cetak)\/penawaran\/(?!baru$)[\w-]+$/],
  ["Pengajuan termin invoice", /^\/akuntansi\/cetak\/invoice\/[\w-]+\/termin\/\d+$/],
  ["DO & tagihan DO", /^\/akuntansi\/(?:dokumen\/invoice\/do|cetak\/tagihan-do)\/(?!baru$)[\w-]+$/],
  ["Faktur", /^\/akuntansi\/cetak\/faktur\/[\w-]+$/],
  ["Invoice U-Ditch", /^\/anak-usaha\/invoice-uditch\/(?!baru$)[\w-]+$/],
  ["Invoice IBN", /^\/anak-usaha\/invoice-ibn\/(?!baru$)[\w-]+$/],
  ["Invoice angkutan", /^\/anak-usaha\/invoice-angkutan\/(?!baru$)[\w-]+$/],
  ["Bukti kas", /^\/akuntansi\/cetak\/kas\/[\w-]+$/],
];

/** Kartu sederhana (jenis dokumen + periode) untuk halaman form lain; tidak perlu bertanya ke server. */
export function pageCard(href: string): CardView {
  const [path, query = ""] = href.split("#")[0].split("?");
  const title = PAGE_TITLE.find(([, re]) => re.test(path.replace(/\/$/, "")))?.[0];
  if (!title) return null;
  const q = new URLSearchParams(query), from = q.get("from") ?? "", to = q.get("to") ?? "";
  const dmy = (d: string) => d.split("-").reverse().join("/");
  return { title, lines: [DAY.test(from) && DAY.test(to) ? `Periode ${dmy(from)} – ${dmy(to)}` : "Buka dokumen"] };
}
export const isDoc = (href: string) => !!(cardRef(href) || pageCard(href));

/** Tag orang ditulis apa adanya di isi pesan: "@Nama Lengkap", atau "@Semua" untuk seluruh grup. */
export const TAG_ALL = "Semua";

/** Pecah teks menjadi teks biasa & tag. Nama terpanjang menang ("Ahmad Rizziq" sebelum "Ahmad"). */
export function splitTags(text: string, names: readonly string[]): { text: string; tag?: string }[] {
  const sorted = [...new Set([...names, TAG_ALL])].filter(Boolean).sort((a, b) => b.length - a.length);
  const low = text.toLowerCase();
  const out: { text: string; tag?: string }[] = [];
  let from = 0;
  for (let i = low.indexOf("@"); i >= 0; i = low.indexOf("@", i + 1)) {
    if (i > 0 && !/[\s(]/.test(text[i - 1])) continue;
    const name = sorted.find((n) => low.startsWith(n.toLowerCase(), i + 1) && !/[\p{L}\p{N}]/u.test(text[i + 1 + n.length] ?? ""));
    if (!name) continue;
    if (i > from) out.push({ text: text.slice(from, i) });
    from = i + 1 + name.length;
    out.push({ text: text.slice(i, from), tag: name });
    i = from - 1;
  }
  if (from < text.length) out.push({ text: text.slice(from) });
  return out;
}

/** Anggota yang ditandai dalam pesan. */
export function taggedIds(body: string, members: readonly { id: number; name: string }[]): number[] {
  const tags = new Set(splitTags(body, members.map((m) => m.name)).map((p) => p.tag).filter(Boolean));
  return members.filter((m) => tags.has(TAG_ALL) || tags.has(m.name)).map((m) => m.id);
}

/** Tag yang sedang diketik tepat sebelum kursor, atau null. */
export function tagQuery(text: string, caret: number): { start: number; q: string } | null {
  const m = /(?:^|[\s(])@([^\n@]{0,30})$/.exec(text.slice(0, caret));
  return m ? { start: caret - m[1].length - 1, q: m[1] } : null;
}

/** Saran nama: awal nama atau awal salah satu katanya. Nama yang sudah lengkap + spasi dianggap selesai. */
export function suggestTags(q: string, names: readonly string[]): string[] {
  const s = q.toLowerCase();
  if (s.endsWith(" ") && names.some((n) => n.toLowerCase() === s.trim())) return [];
  return names.filter((n) => { const l = n.toLowerCase(); return l.startsWith(s) || l.split(/\s+/).some((w) => w.startsWith(s)); }).slice(0, 8);
}

/** Jeda cek pesan baru: cepat saat ramai, melambat saat diam. Notifikasi push memanggil cek seketika. */
export function pollDelay(idleMs: number) {
  if (idleMs < 2 * 60_000) return 5_000;
  if (idleMs < 10 * 60_000) return 20_000;
  return 60_000;
}

export function previewOf(body: string, files: number, deleted: boolean) {
  if (deleted) return "Pesan dihapus";
  const text = linkify(body).map((p) => (p.internal && isDoc(p.href!) ? "[dokumen]" : p.text)).join("").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, 90) : files ? `${files} berkas` : "";
}
