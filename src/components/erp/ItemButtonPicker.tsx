"use client";

// Pilih barang dengan tombol seperti input Hasil Produksi: kategori → ukuran / tipe → warna → mutu (K-300 / K-350 / K-400 / K-450). Grade B, Reject, Jasa = kategori sendiri.
// Pemilik 21–22/12/2026: "untuk cara input barang di invoice samakan dengan input produksi" + "untuk do, sistem input barang nya seperti buat invoice"
// — sama dengan app kirim. Kotak cari (Select) tetap ada di bawahnya untuk mencari cepat.
import { useEffect, useMemo, useState, type CSSProperties } from "react";

export type PickOption = { value: string; name: string; category?: string; parts?: string[] };

/** Urutan tombol kategori, sama dengan app kirim (29/12/2026); yang tidak terdaftar di akhir. */
export const CATEGORY_ORDER = ["Buis Beton", "Genteng Beton", "Grass Block", "Greffel", "Kanstin", "Paving", "Tutup Buis Beton", "Tutup U-Ditch", "U-Ditch", "Set U-Ditch", "Jasa & ongkos", "Grade B", "Reject"];
const rank = (category: string) => { const i = CATEGORY_ORDER.indexOf(category); return i < 0 ? CATEGORY_ORDER.length : i; };
const VARIANT = /\s*\((Grade B|Reject)\)$/i;

/** Kategori tombol dari nama barang. Grade B & Reject punya kategori sendiri. */
export function pickCategory(name: string): string {
  const n = name.trim().toLowerCase();
  if (n.endsWith("(grade b)")) return "Grade B";
  if (n.endsWith("(reject)")) return "Reject";
  if (n.startsWith("set ")) return "Set U-Ditch";
  if (n.startsWith("paving")) return "Paving";
  if (n.startsWith("genteng")) return "Genteng Beton";
  if (/^tutup u-?ditch/.test(n)) return "Tutup U-Ditch";
  if (/^u-?ditch/.test(n)) return "U-Ditch";
  if (n.startsWith("tutup buis")) return "Tutup Buis Beton";
  if (n.startsWith("buis")) return "Buis Beton";
  if (n.startsWith("greffel")) return "Greffel";
  if (/^(ks |kanstin|s \(tali|stopper)/.test(n)) return "Kanstin";
  if (n.startsWith("grass")) return "Grass Block";
  return "Lainnya";
}

/** Tingkat tombol dari nama: bagian " · "; paving tanpa mutu = K-350. Tanda Grade B / Reject sudah jadi kategorinya. */
export function pickParts(name: string): string[] {
  const parts = name.replace(VARIANT, "").split(" · ").map((p) => p.trim()).filter(Boolean);
  const last = parts.at(-1) ?? "";
  if (!VARIANT.test(name) && /^paving/i.test(name) && parts.length > 1 && !/^k-?\s*\d{3}$/i.test(last)) parts.push("K-350");
  return parts;
}

const btn = (on: boolean, big = false, dashed = false): CSSProperties => ({
  border: `1px ${dashed && !on ? "dashed" : "solid"} ${on ? "#1f6b72" : "#cbd5e1"}`, background: on ? "#f0faf8" : "#fff", color: on ? "#1f6b72" : "#475569",
  borderRadius: 8, padding: big ? "5px 10px" : "3px 8px", fontSize: big ? 13 : 12, fontWeight: 600, cursor: "pointer", lineHeight: 1.3,
});

export function ItemButtonPicker({ options, value, onChange, manual, onManual, manualLabel = "Bukan dari stok" }: { options: PickOption[]; value: string; onChange: (value: string) => void; manual?: boolean; onManual?: () => void; manualLabel?: string }) {
  const full = useMemo(() => options.map((o) => ({ ...o, cat: o.category ?? pickCategory(o.name), segs: o.parts ?? pickParts(o.name) })), [options]);
  const current = manual ? undefined : full.find((o) => o.value === value);
  const [category, setCategory] = useState(current?.cat ?? "");
  const [path, setPath] = useState<string[]>(current ? current.segs.slice(0, -1) : []);
  // Barang dipilih dari kotak cari → tombol ikut pindah ke kategori / tingkat barang itu.
  useEffect(() => {
    if (!current) return;
    if (category !== current.cat || !path.every((p, i) => current.segs[i] === p)) { setCategory(current.cat); setPath(current.segs.slice(0, -1)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const categories = useMemo(() => [...new Set(full.map((o) => o.cat))].sort((a, b) => rank(a) - rank(b)), [full]);
  const inCategory = full.filter((o) => o.cat === category);
  const matching = inCategory.filter((o) => path.every((p, i) => o.segs[i] === p));
  const level = path.length;
  const nextParts = [...new Set(matching.map((o) => o.segs[level]).filter((p): p is string => Boolean(p)))];

  const pickPart = (part: string) => {
    const next = [...path, part];
    const left = inCategory.filter((o) => next.every((p, i) => o.segs[i] === p));
    const exact = left.find((o) => o.segs.length === next.length);
    if (left.length === 1) { onChange(left[0].value); setPath(left[0].segs.slice(0, -1)); return; }
    if (exact && left.every((o) => o === exact)) { onChange(exact.value); return; }
    setPath(next);
    if (exact) onChange(exact.value);
  };

  return (
    <div style={{ display: "grid", gap: 6, border: "1px solid #e2e8f0", background: "#f8fafc", borderRadius: 10, padding: 8, minWidth: "min(340px, calc(100vw - 110px))" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
        {categories.map((c) => <button key={c} type="button" style={btn(category === c, true)} onClick={() => { setCategory(c); setPath([]); }}>{c}</button>)}
        {onManual && <button type="button" style={{ ...btn(Boolean(manual), true, true), ...(manual ? { borderColor: "#d97706", background: "#fffbeb", color: "#92400e" } : {}) }} onClick={() => { setCategory(""); setPath([]); onManual(); }}>{manualLabel}</button>}
      </div>
      {category && (
        <div style={{ display: "grid", gap: 4 }}>
          {path.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, fontSize: 12, color: "#64748b" }}>
            {path.map((p, i) => <button key={i} type="button" style={{ border: 0, background: "#fff", borderRadius: 4, padding: "1px 6px", color: "#1f6b72", fontWeight: 600, cursor: "pointer", textDecoration: "underline" }} onClick={() => setPath(path.slice(0, i))}>{p}</button>)}<span>›</span>
          </div>}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {nextParts.map((p) => { const on = current ? current.segs[level] === p && path.every((x, i) => current.segs[i] === x) : false; return <button key={p} type="button" style={btn(on)} onClick={() => pickPart(p)}>{p}</button>; })}
            {!nextParts.length && <span className="small muted">Pilih kategori lain atau cari di bawah.</span>}
          </div>
        </div>
      )}
    </div>
  );
}
