"use client";
// Pratinjau lampiran Excel / CSV di email. Berkas dibaca di peramban (bukan di server) dan ditampilkan sebagai tabel teks.
import { useEffect, useState } from "react";
import { MAX_BYTES, MAX_COLS, MAX_ROWS, readSheets, type SheetGrid } from "@/lib/mail/sheet";
import { loadXlsx } from "@/lib/ops/excel";

export function SheetPreview({ src, csv, size }: { src: string; csv: boolean; size: number }) {
  const tooBig = size > MAX_BYTES;
  const [sheets, setSheets] = useState<SheetGrid[] | null>(null);
  const [error, setError] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (tooBig) return;
    let live = true;
    setSheets(null); setError(""); setActive(0);
    (async () => {
      try {
        const res = await fetch(src, { credentials: "same-origin" });
        if (!res.ok) throw new Error(String(res.status));
        const data = await readSheets(await loadXlsx(), await res.arrayBuffer(), csv);
        if (live) setSheets(data);
      } catch {
        if (live) setError("Berkas ini tidak bisa ditampilkan (rusak atau dikunci kata sandi). Silakan unduh.");
      }
    })();
    return () => { live = false; };
  }, [src, csv, tooBig]);

  if (tooBig) return <p className="mail-sheet-note">Berkas terlalu besar untuk pratinjau. Silakan unduh.</p>;
  if (error) return <p className="mail-sheet-note" role="alert">{error}</p>;
  if (!sheets) return <p className="mail-sheet-note">Memuat pratinjau…</p>;
  const s = sheets[active];
  return (
    <div>
      {sheets.length > 1 && (
        <div className="mail-sheet-tabs">
          {sheets.map((x, i) => (
            <button key={x.name} type="button" aria-pressed={i === active} className={`btn btn-sm ${i === active ? "btn-primary" : "btn-ghost"}`} onClick={() => setActive(i)}>{x.name}</button>
          ))}
        </div>
      )}
      {!s || s.rows.length === 0 ? <p className="mail-sheet-note">Lembar ini kosong.</p> : (
        <div className="mail-sheet-scroll" tabIndex={0} role="region" aria-label={`Lembar ${s.name}`}>
          <table className="mail-sheet">
            <thead><tr><th />{s.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>
              {s.rows.map((row, r) => (
                <tr key={r}>
                  <th>{r + 1}</th>
                  {row.map((c, i) => c && <td key={i} colSpan={c.colSpan} rowSpan={c.rowSpan} className={c.num ? "is-num" : undefined}>{c.text}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {s?.cut && <p className="mail-sheet-note">Hanya {MAX_ROWS} baris dan {MAX_COLS} kolom pertama yang ditampilkan. Unduh untuk melihat semuanya.</p>}
      {s?.computed && <p className="mail-sheet-note">Berkas ini tidak menyimpan hasil rumusnya, jadi hasilnya dihitung oleh pratinjau ini.</p>}
      {s?.formulaOnly && <p className="mail-sheet-note">Sel berawalan “=” berisi rumus yang belum bisa dihitung di pratinjau. Buka di Excel untuk melihat hasilnya.</p>}
    </div>
  );
}
