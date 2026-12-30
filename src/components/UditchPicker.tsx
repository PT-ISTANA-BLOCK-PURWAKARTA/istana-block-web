"use client";

// Pilih ukuran U-Ditch → gambar penampang, harga, berat, perkiraan unit & total, lalu WhatsApp dengan pesan yang sudah terisi.
import { useState } from "react";
import { rupiah, waLink } from "@/lib/format";
import { parseMeters, uditchEstimate, uditchWaText, type UditchSize } from "@/lib/uditch";
import "./uditch-picker.css";

const QUICK_METERS = ["25", "50", "100"];

/** Penampang sesuai skala: lebar & tinggi dalam, cover di atas bila dipilih. */
function Section({ label, cover }: { label: string; cover: boolean }) {
  const [w, h] = label.split("×").map(Number);
  const wall = 8, floor = 104, left = 74 - w / 2;
  const top = floor - h;
  return (
    <svg className="ud-draw" viewBox="0 0 150 134" aria-hidden="true">
      <path className="ud-water" d={`M${left} ${floor - h * 0.42}h${w}V${floor}H${left}z`} />
      <path className="ud-beton" d={`M${left - wall} ${top}h${wall}V${floor}h${w}V${top}h${wall}V${floor + wall}H${left - wall}z`} />
      {cover && <rect className="ud-cover" x={left - wall} y={top - 9} width={w + wall * 2} height="8" rx="1.5" />}
      <text x="74" y="129" textAnchor="middle">{w} cm</text>
      <text x={left + w + wall + 5} y={floor - h / 2 + 4}>{h} cm</text>
    </svg>
  );
}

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
      <div className="ud-top">
        <div aria-live="polite">
          <span className="ud-name">U-Ditch {size.label}</span>
          <b className="ud-price">{size.price != null ? rupiah(size.price) : "Hubungi admin"}</b>
          <span className="ud-meta">per unit 1,2 m{size.weight && ` · ${size.weight}`}<br />belum termasuk ongkir</span>
        </div>
        <Section label={size.label} cover={Boolean(cover)} />
      </div>
      <fieldset>
        <legend>Pilih ukuran <span>lebar × tinggi, cm</span></legend>
        <div className="ud-sizes">
          {sizes.map((s) => (
            <label key={s.key}>
              <input type="radio" name="ukuran-uditch" value={s.key} checked={s.key === size.key} onChange={() => setKey(s.key)} />
              <b>{s.label}</b>
              <span>{s.price != null ? rupiah(s.price) : "Hubungi"}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {size.covers.length > 0 && (
        <fieldset>
          <legend>Tutup saluran</legend>
          <div className="ud-covers">
            {[null, ...size.covers].map((c) => (
              <label key={c?.kind ?? "tanpa"}>
                <input type="radio" name="cover-uditch" value={c?.kind ?? ""} checked={(cover?.kind ?? "") === (c?.kind ?? "")} onChange={() => setKind(c?.kind ?? "")} />
                <b>{c ? c.label.replace(/^Cover h/, "H").replace(/^Cover l/, "L") : "Tanpa tutup"}</b>
                <span>{!c ? "saluran terbuka" : c.price != null ? `${rupiah(c.price)}/pcs` : "minta harga"}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="ud-length">
        <label htmlFor="ud-meter">Panjang saluran</label>
        <div>
          <span className="ud-input">
            <input id="ud-meter" inputMode="decimal" value={length} onChange={(ev) => setLength(ev.target.value)} placeholder="60" maxLength={9} />
            <i>meter</i>
          </span>
          {QUICK_METERS.map((m) => <button key={m} type="button" aria-pressed={length === m} onClick={() => setLength(length === m ? "" : m)}>{m} m</button>)}
        </div>
        {length.trim() && meters == null && <small>Isi dengan angka, contoh 60 atau 25,5.</small>}
      </div>
      {(meters != null || cover) && (
        <p className="ud-total" aria-live="polite">
          <span>{n(e.units)} unit U-Ditch{e.covers > 0 && ` + ${n(e.covers)} tutup`}{cover?.load && <small>{cover.load}</small>}</span>
          <b>{e.total != null ? `± ${rupiah(e.total)}` : "Dihitung di penawaran"}</b>
        </p>
      )}
      <div className="ud-cta">
        <p><b>Harga masih bisa kurang.</b> Kirim jumlah dan lokasi proyek untuk mendapatkan penawaran terbaik.</p>
        <a className="btn btn-primary" href={waLink(whatsapp, uditchWaText(size, cover, meters, fromAds))} target="_blank" rel="noopener noreferrer">
          Dapatkan penawaran {size.label}
        </a>
      </div>
    </div>
  );
}
