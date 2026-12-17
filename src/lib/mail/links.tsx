// Tautan di isi email teks: URL bisa diklik (tab baru) dan tautan penting ditampilkan sebagai tombol.
import type { ReactNode } from "react";

const URL_RE = /https?:\/\/[^\s<>"'\]\)]+/g;

function cleanUrl(u: string): string {
  return u.replace(/[.,;:!?]+$/, "");
}

export type MailLink = { url: string; label: string; host: string };

/** Daftar tautan unik dari isi teks; label diambil dari "Label: url" atau "[Label](url)" bila ada. */
export function extractLinks(text: string, max = 6): MailLink[] {
  const out: MailLink[] = [];
  const seen = new Set<string>();
  for (const line of text.split("\n")) {
    for (const m of line.matchAll(URL_RE)) {
      const url = cleanUrl(m[0]);
      if (seen.has(url)) continue;
      let host = "";
      try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { continue; }
      const before = line.slice(0, m.index ?? 0);
      const md = before.match(/\[([^\]\n]{2,40})\]\($/);
      const colon = before.match(/([A-Za-zÀ-ɏ][\wÀ-ɏ .'-]{1,38}):\s*$/);
      const label = (md?.[1] && !/^https?:/i.test(md[1]) ? md[1] : colon?.[1] ?? "").trim();
      seen.add(url);
      out.push({ url, label: label || host, host });
    }
  }
  // Tautan berlabel (mis. "Reset Password") didahulukan, lalu sisanya.
  out.sort((a, b) => Number(b.label !== b.host) - Number(a.label !== a.host));
  return out.slice(0, max);
}

/** Isi teks dengan URL yang bisa diklik. */
export function linkify(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(URL_RE)) {
    const start = m.index ?? 0;
    const url = cleanUrl(m[0]);
    if (start > last) parts.push(text.slice(last, start));
    parts.push(<a key={i++} href={url} target="_blank" rel="noopener noreferrer nofollow">{url}</a>);
    last = start + url.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
