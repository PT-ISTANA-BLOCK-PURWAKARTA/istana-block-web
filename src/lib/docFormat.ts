// Menampilkan nilai sel Excel seperti di Excel (format angka/tanggal Indonesia). Murni, dipakai pratinjau dokumen.

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const two = (n: number) => String(n).padStart(2, "0");

/** Tanggal Excel (ExcelJS: jam dinding disimpan sebagai UTC). */
export function dateText(value: Date, numFmt = "dd/mm/yyyy"): string {
  let hour = false;
  return numFmt.replace(/dddd|mmmm|mmm|yyyy|dd|mm|hh|ss|d|m|h/gi, (raw) => {
    const token = raw.toLowerCase();
    if (token === "hh" || token === "h") { hour = true; return two(value.getUTCHours()); }
    if (token === "mm" && hour) { hour = false; return two(value.getUTCMinutes()); }
    if (token === "ss") return two(value.getUTCSeconds());
    if (token === "dddd") return DAYS[value.getUTCDay()];
    if (token === "dd") return two(value.getUTCDate());
    if (token === "d") return String(value.getUTCDate());
    if (token === "mmmm") return MONTHS[value.getUTCMonth()];
    if (token === "mmm") return MONTHS[value.getUTCMonth()].slice(0, 3);
    if (token === "mm") return two(value.getUTCMonth() + 1);
    if (token === "m") return String(value.getUTCMonth() + 1);
    return String(value.getUTCFullYear());
  });
}

export function numberText(value: number, numFmt?: string): string {
  if (!numFmt || numFmt === "General" || numFmt === "@") return value.toLocaleString("id-ID", { useGrouping: false, maximumFractionDigits: 6 });
  const parts = numFmt.split(";");
  const own = value < 0 && parts[1] !== undefined;
  const section = (value === 0 && parts[2] !== undefined ? parts[2] : own ? parts[1] : parts[0]).replace(/\[[^\]]*\]|_.|\*./g, "").replace(/\\(.)/g, "$1");
  const percent = section.includes("%");
  let used = false;
  const text = section.split(/("[^"]*")/).map((piece) => {
    if (piece.startsWith('"')) return piece.slice(1, -1);
    return piece.replace(/[#0][#0,]*(?:\.([#0]+))?/, (core, decimals: string | undefined) => {
      used = true;
      const min = (decimals ?? "").replace(/#/g, "").length;
      return Math.abs(percent ? value * 100 : value).toLocaleString("id-ID", { useGrouping: core.includes(","), minimumFractionDigits: min, maximumFractionDigits: (decimals ?? "").length });
    });
  }).join("");
  return used && value < 0 && !own ? `-${text}` : text;
}

/** Isi satu sel sebagai teks; rumus memakai hasil hitungnya. */
export function valueText(value: unknown, numFmt?: string): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : dateText(value, /[dmyh]/i.test(numFmt ?? "") ? numFmt : undefined);
  if (typeof value === "number") return numFmt && /[dy]{2}|hh/i.test(numFmt.replace(/"[^"]*"/g, "")) ? dateText(new Date(Math.round((value - 25569) * 86_400_000)), numFmt) : numberText(value, numFmt);
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  if (typeof value === "object") {
    const v = value as { richText?: { text: string }[]; text?: unknown; result?: unknown; error?: string; formula?: string; sharedFormula?: string };
    if (v.richText) return v.richText.map((r) => r.text).join("");
    if (v.formula !== undefined || v.sharedFormula !== undefined || "result" in v) return valueText(v.result, numFmt);
    if (v.text !== undefined) return valueText(v.text, numFmt);
    return v.error ?? "";
  }
  return String(value);
}

/** Footer cetak Excel ("&L…&C…&R…") menjadi tiga bagian teks. */
export function footerParts(footer: string | undefined, page: number, pages: number, date: string): [string, string, string] {
  const out: Record<string, string> = { L: "", C: "", R: "" };
  for (const [, side, body] of (footer ?? "").matchAll(/&([LCR])([\s\S]*?)(?=&[LCR]|$)/g)) {
    out[side] = body.replace(/&"[^"]*"/g, "").replace(/&\d+/g, "").replace(/&P/g, String(page)).replace(/&N/g, String(pages)).replace(/&D/g, date).replace(/&[BIU]/g, "");
  }
  return [out.L, out.C, out.R];
}

