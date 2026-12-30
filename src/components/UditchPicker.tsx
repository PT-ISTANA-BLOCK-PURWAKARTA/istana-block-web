"use client";

// Pilih ukuran U-Ditch → harga, berat, perkiraan unit & total, lalu WhatsApp dengan pesan yang sudah terisi.
import { useState } from "react";
import { rupiah, waLink } from "@/lib/format";
import { parseMeters, uditchEstimate, uditchWaText, type UditchSize } from "@/lib/uditch";
import "./uditch-picker.css";

export function UditchPicker({ sizes, whatsapp, fromAds }: { sizes: UditchSize[]; whatsapp: string; fromAds?: boolean }) {
  const [key, setKey] = useState(sizes[0].key);
  const [kind, setKind] = useState("");
  const [length, setLength] = useState("");
  const size = sizes.find((s) => s.key === key) ?? sizes[0];
  const cover = size.covers.find((c) => c.kind === kind);
  const meters = parseMeters(length);
  const e = uditchEstimate(size, cover, meters);
  const n = (v: number) => v.toLocaleString("id-ID");
  return (
    <div className="ud-pick" id="pilih-ukuran">
      <fieldset>
        <legend>Pilih ukuran <span>lebar × tinggi, cm</span></legend>
        <div className="ud-sizes">
          {sizes.map((s) => (
            <label key={s.key} className={s.key === size.key ? "is-on" : undefined}>
              <input type="radio" name="ukuran-uditch" value={s.key} checked={s.key === size.key} onChange={() => setKey(s.key)} />
              <b>{s.label}</b>
              <span>{s.price != null ? rupiah(s.price) : "Hubungi"}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="ud-fields">
        <label>
          <span>Panjang saluran (meter)</span>
          <input inputMode="decimal" value={length} onChange={(ev) => setLength(ev.target.value)} placeholder="contoh: 60" maxLength={9} />
        </label>
        {size.covers.length > 0 && (
          <label>
            <span>Cover / tutup</span>
            <select value={cover?.kind ?? ""} onChange={(ev) => setKind(ev.target.value)}>
              <option value="">Tanpa cover</option>
              {size.covers.map((c) => <option key={c.kind} value={c.kind}>{c.label}{c.price != null ? ` · ${rupiah(c.price)}/pcs` : " · harga di penawaran"}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="ud-result" aria-live="polite">
        <p>
          <b>{size.price != null ? rupiah(size.price) : "Hubungi admin"}</b>{size.price != null && <span>/unit 1,2 m</span>}
          <small>U-Ditch {size.label} cm{size.weight && ` · ${size.weight}`} · belum termasuk ongkir</small>
        </p>
        {(meters != null || cover) && (
          <p className="ud-total">
            <small>{n(e.units)} unit U-Ditch{e.covers > 0 && ` + ${n(e.covers)} cover`}{cover?.load && ` (${cover.load})`}</small>
            <b>{e.total != null ? `± ${rupiah(e.total)}` : "Total dihitung di penawaran"}</b>
          </p>
        )}
        {length.trim() && meters == null && <p className="ud-total"><small>Isi panjang dengan angka, contoh 60 atau 25,5.</small></p>}
      </div>
      <p className="ud-nego"><b>Harga masih bisa kurang.</b> Kirim jumlah dan lokasi proyek untuk mendapatkan penawaran terbaik.</p>
      <a className="btn btn-primary" href={waLink(whatsapp, uditchWaText(size, cover, meters, fromAds))} target="_blank" rel="noopener noreferrer">
        Dapatkan penawaran {size.label} via WhatsApp
      </a>
    </div>
  );
}
