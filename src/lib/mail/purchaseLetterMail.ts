// Isi email surat pesanan barang ke pemasok (permintaan pemilik 26/12/2026: tombol "Kirim email" di surat eksternal F-IB-10).
type Item = { name: string; quantity: number | null; unit?: string | null; price?: number | null; total?: number | null; note?: string | null };
export type LetterForMail = {
  number: string | null; supplierName: string; contactName?: string | null; items: Item[]; showPrices: boolean;
  deliveryTo?: string | null; neededBy?: string | null; receiverName?: string | null; receiverPhone?: string | null;
  payment?: string | null; paymentDays?: number | null; note?: string | null;
};

const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString("id-ID")}`;
const day = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00Z`).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : d);

export const letterPdfName = (number: string | null) => `Surat Pesanan ${(number ?? "").replace(/[\\/:*?"<>|]+/g, "-")}.pdf`;

export function purchaseLetterMail(l: LetterForMail, company: string): { subject: string; body: string } {
  const lineTotal = (i: Item) => i.total ?? (i.price != null && i.quantity != null ? i.price * i.quantity : null);
  const prices = l.showPrices && l.items.some((i) => i.price || i.total);
  const items = l.items.map((i, n) => {
    const qty = i.quantity != null ? `${i.quantity.toLocaleString("id-ID", { maximumFractionDigits: 2 })} ${i.unit ?? ""}`.trim() : "";
    const total = lineTotal(i);
    const cost = !prices ? "" : [i.price ? `@ ${rupiah(i.price)}` : "", total ? rupiah(total) : ""].filter(Boolean).join(" = ");
    return `${n + 1}. ${[i.name, qty, cost].filter(Boolean).join(" - ")}${i.note ? ` (${i.note})` : ""}`;
  });
  const total = l.items.reduce((s, i) => s + (lineTotal(i) ?? 0), 0);
  const pay = [l.paymentDays ? `Tempo ${l.paymentDays} hari setelah barang diterima` : null, l.payment].filter(Boolean).join(" · ");
  const receiver = [l.receiverName, l.receiverPhone].filter(Boolean).join(" · ");
  const info = [
    l.deliveryTo && `Dikirim ke: ${l.deliveryTo}`,
    l.neededBy && `Dibutuhkan tanggal: ${day(l.neededBy)}`,
    receiver && `Penerima barang: ${receiver}`,
    pay && `Pembayaran: ${pay}`,
    l.note && `Catatan: ${l.note}`,
  ].filter(Boolean);
  const body = [
    `Kepada Yth.\n${l.supplierName}${l.contactName ? `\nU.p. ${l.contactName}` : ""}`,
    "Dengan hormat,",
    `Bersama email ini, ${company} bermaksud memesan barang sesuai Surat Pesanan No. ${l.number} dengan rincian sebagai berikut:`,
    [...items, ...(prices && total > 0 ? [`Total: ${rupiah(total)}`] : [])].join("\n"),
    info.join("\n"),
    `Surat pesanan resmi terlampir. Mohon konfirmasi ketersediaan barang${prices ? "" : ", harga,"} dan jadwal pengirimannya dengan membalas email ini.`,
    `Atas perhatian dan kerja samanya kami ucapkan terima kasih.\n\nHormat kami,\n${company}`,
  ].filter(Boolean).join("\n\n");
  return { subject: `Surat Pesanan Barang No. ${l.number} - ${company}`, body };
}
