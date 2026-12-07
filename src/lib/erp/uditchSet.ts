// Set U-Ditch (padanan app kirim, 07/12/2026): 1 set = 1 U-Ditch + 2 tutup/cover selebar U-Ditch (60 cm), LD atau HD.
// Di invoice ditulis "Set U-Ditch 40×60×120 + 2 Cover LD" bersatuan "set"; barang stoknya U-Ditch, cover ikut keluar saat posting.

export const SET_COVERS = 2;
export type SetGrade = "LD" | "HD";

export const isSetUnit = (unit: string | null | undefined) => /^\s*set\s*$/i.test(unit ?? "");
/** LD bila teks menyebut LD, selain itu HD. */
export const setGrade = (text: string | null | undefined): SetGrade => (/\bLD\b/i.test(text ?? "") ? "LD" : "HD");
/** "U-Ditch 40×60×120" → "Set U-Ditch 40×60×120 + 2 Cover LD". */
export const setName = (uditchName: string, grade: SetGrade) => `Set ${uditchName} + ${SET_COVERS} Cover ${grade}`;
/** "Set U-Ditch 40×60×120 + 2 Cover LD" → { uditch: "U-Ditch 40×60×120", grade: "LD" }. */
export function parseSetName(name: string): { uditch: string; grade: SetGrade } | null {
  const m = name.trim().match(/^set\s+(u-?ditch\s+.+?)\s*\+\s*\d+\s*cover\s*(LD|HD)?\s*$/i);
  return m ? { uditch: m[1], grade: setGrade(m[2]) } : null;
}
/** Nama tutup untuk U-Ditch: "U-Ditch 40×60×120" + LD → "Tutup U-Ditch 40×60 LD". */
export function coverNameOf(uditchName: string, grade: SetGrade) {
  const width = uditchName.match(/(\d+)\s*[×x]/)?.[1];
  return width ? `Tutup U-Ditch ${width}×60 ${grade}` : null;
}

/** Nama barang untuk dokumen tamu (surat jalan, lacak kiriman): keterangan mutu internal "(Grade B)" tidak ditampilkan. */
export const customerItemName = (name: string) => name.replace(/\s*\(grade\s*b\)\s*/gi, " ").trim();
/** Barang stok mutu Grade B / Reject: dipilih saat surat jalan / muat, bukan di invoice. */
export const isGradeVariant = (name: string) => /\((grade\s*b|reject)\)/i.test(name);
