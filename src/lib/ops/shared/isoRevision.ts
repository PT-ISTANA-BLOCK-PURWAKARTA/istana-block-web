import type { IsoCode } from "./isoForms";

export const ISO_NOTICE = "DOKUMEN INTERNAL - penggandaan & distribusi form ini harus seizin manajemen PT. Istana Block Purwakarta; form cetak tanpa No. Seri Cetak dianggap TIDAK TERKENDALI.";
/** Revisi & tanggal terbit seperti tertulis di file form asli (default Rev. 00, 15/10/2026). */
const REVISION: Partial<Record<IsoCode, [string, string]>> = {
  "F-IB-07": ["01", "29/10/2026"], "F-IB-08": ["01", "29/10/2026"], "F-IB-10": ["01", "29/10/2026"], "F-IB-17": ["00", "29/10/2026"], "F-IB-18": ["00", "15/11/2026"],
};
export const revisionOf = (code: IsoCode) => REVISION[code] ?? ["00", "15/10/2026"];
