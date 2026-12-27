// Aturan murni penghitung pengunjung situs: dipakai komponen VisitCounter (klien), /api/kunjungan, dan ringkasan /situs.
export const HIT_KINDS = ["lihat", "pengunjung", "kembali", "wa", "telepon", "email"] as const;
export type HitKind = (typeof HIT_KINDS)[number];
export const SOURCES = ["Iklan Google", "Google", "Google Maps", "Facebook / Instagram", "TikTok", "YouTube", "WhatsApp", "Pencari lain", "Situs lain", "Langsung"] as const;

/** Asal kunjungan dari alamat perujuk & penanda iklan. Hanya nama kelompoknya yang disimpan. */
export function sourceOf(referrer: string, search: string, ownHost: string): (typeof SOURCES)[number] {
  const q = new URLSearchParams(search);
  if (q.has("gclid") || q.has("gbraid") || q.has("wbraid") || /^(cpc|ppc|paid)$/i.test(q.get("utm_medium") ?? "")) return "Iklan Google";
  if (/gbp|gmb|google.?business|maps/i.test(`${q.get("utm_source") ?? ""} ${q.get("utm_campaign") ?? ""}`)) return "Google Maps";
  let host = "";
  try { host = new URL(referrer).hostname.toLowerCase(); } catch { /* tanpa perujuk */ }
  const bare = (h: string) => h.replace(/^www\./, "");
  if (!host || bare(host) === bare(ownHost)) return "Langsung";
  if (/(^|\.)(maps|business)\.google\./.test(host)) return "Google Maps";
  if (/(^|\.)google\.|googlequicksearchbox/.test(host)) return "Google";
  if (/(facebook|instagram|fb)\.(com|me)$/.test(host)) return "Facebook / Instagram";
  if (/tiktok\.com$/.test(host)) return "TikTok";
  if (/(youtube\.com|youtu\.be)$/.test(host)) return "YouTube";
  if (/(whatsapp\.com|wa\.me)$/.test(host)) return "WhatsApp";
  if (/(bing\.com|yahoo\.com|duckduckgo\.com|yandex\.\w+|ecosia\.org)$/.test(host)) return "Pencari lain";
  return "Situs lain";
}

/** Tautan kontak ke kami. Tombol "bagikan ke WhatsApp" (tanpa nomor) tidak dihitung. */
export function contactKind(href: string): HitKind | null {
  if (/^https?:\/\/(wa\.me\/\+?\d|(api|web)\.whatsapp\.com\/send\/?\?(.*&)?phone=)/i.test(href)) return "wa";
  if (/^tel:/i.test(href)) return "telepon";
  if (/^mailto:.+@/i.test(href)) return "email";
  return null;
}

export type Hit = { kinds: HitKind[]; path: string; source: string };

/** Periksa kiriman browser; null = tolak. */
export function parseHit(body: unknown): Hit | null {
  if (!body || typeof body !== "object") return null;
  const { k, p, s } = body as Record<string, unknown>;
  if (!Array.isArray(k) || !k.length || k.length > 3 || typeof p !== "string") return null;
  const kinds = [...new Set(k)].filter((x): x is HitKind => (HIT_KINDS as readonly unknown[]).includes(x));
  if (kinds.length !== k.length) return null;
  if (!/^\/[a-z0-9\-/]{0,100}$/.test(p)) return null;
  return { kinds, path: p, source: (SOURCES as readonly unknown[]).includes(s) ? (s as string) : "Langsung" };
}

export const isBot = (ua: string) => !ua || /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|curl|wget|python|monitor/i.test(ua);
