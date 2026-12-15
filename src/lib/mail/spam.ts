// Penyaring spam / penipuan untuk email masuk @istanablock.com (permintaan pemilik 15/12/2026).
// Skor dari beberapa tanda; skor >= SPAM_MIN → folder "spam" + alasan ditampilkan sebagai peringatan merah.
export const SPAM_MIN = 4;

type Input = { fromAddr: string; fromName?: string; subject?: string; text?: string; html?: string; attachmentNames?: string[]; authResults?: string };

const DANGER_EXT = /\.(exe|scr|com|pif|bat|cmd|js|jse|vbs|vbe|wsf|hta|msi|lnk|iso|img|rar|7z|zip|ace|jar|ps1)$/i;
// Lembaga yang sering ditiru + domain resmi mereka.
const BRANDS: [RegExp, RegExp][] = [
  [/\b(pajak|djp|coretax|npwp|e-?faktur)\b/i, /(^|\.)pajak\.go\.id$/i],
  [/\bbca\b/i, /(^|\.)(bca\.co\.id|klikbca\.com)$/i],
  [/\bbank mandiri\b|\blivin\b/i, /(^|\.)bankmandiri\.co\.id$/i],
  [/\bbri\b|bank rakyat/i, /(^|\.)bri\.co\.id$/i],
  [/\bbni\b/i, /(^|\.)bni\.co\.id$/i],
  [/\b(google|gmail)\b/i, /(^|\.)(google\.com|gmail\.com|youtube\.com)$/i],
  [/\b(microsoft|outlook|office ?365)\b/i, /(^|\.)(microsoft\.com|outlook\.com|office\.com)$/i],
  [/\b(bpjs)\b/i, /(^|\.)bpjs(-?ketenagakerjaan|-?kesehatan)?\.go\.id$/i],
];
const URGENT = [/sanksi/i, /batas waktu|tenggat/i, /diblokir|dinonaktifkan|ditangguhkan/i, /verifikasi (akun|data|pajak)/i, /bukan spam|whitelist|daftar putih/i, /segera\b/i, /denda/i, /hadiah|menang(kan)? undian/i];

export function spamCheck(m: Input): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;
  const add = (n: number, why: string) => { score += n; reasons.push(why); };
  const body = `${m.subject ?? ""}\n${m.text ?? ""}`;
  const domain = (m.fromAddr.split("@")[1] ?? "").toLowerCase();
  const auth = (m.authResults ?? "").toLowerCase();
  if (/spf=(fail|softfail)/.test(auth)) add(2, "Alamat pengirim gagal verifikasi (SPF)");
  if (/dkim=fail/.test(auth)) add(2, "Tanda tangan email tidak sah (DKIM)");
  if (/dmarc=fail/.test(auth)) add(3, "Pengirim memalsukan domain (DMARC gagal)");
  if (/winrar|7-?zip|arsip terkompresi|file terkompresi|ekstrak/i.test(body)) add(3, "Meminta membuka / mengekstrak file arsip (zip/rar)");
  const bad = (m.attachmentNames ?? []).filter((n) => DANGER_EXT.test(n.trim()));
  if (bad.length) add(3, `Lampiran berbahaya: ${bad.join(", ")}`);
  if (/https?:\/\/[^\s"'<>]+\.(zip|rar|7z|exe|scr|iso)\b/i.test(`${m.text ?? ""} ${m.html ?? ""}`)) add(3, "Tautan langsung ke file zip/rar/exe");
  for (const [brand, official] of BRANDS) {
    if (brand.test(`${m.subject ?? ""} ${m.fromName ?? ""}`) && !official.test(domain)) { add(3, `Mengatasnamakan lembaga resmi dari alamat tidak resmi (${domain || "?"})`); break; }
  }
  const urgent = URGENT.filter((r) => r.test(body)).length;
  if (urgent) add(Math.min(urgent, 3), "Kalimat menakut-nakuti / mendesak (sanksi, batas waktu, blokir)");
  if (/https?:\/\/(\d{1,3}\.){3}\d{1,3}|https?:\/\/(bit\.ly|tinyurl\.com|s\.id|cutt\.ly|is\.gd|t\.co)\//i.test(`${m.text ?? ""} ${m.html ?? ""}`)) add(1, "Tautan tersamar (alamat IP / pemendek tautan)");
  return { score, reasons };
}
