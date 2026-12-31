"use client";

// Pilih jenis, tebal, warna & luas paving → harga per m², jumlah keping & perkiraan total, lalu WhatsApp dengan pesan yang sudah terisi.
import { useState } from "react";
import { rupiah, waLink } from "@/lib/format";
import { pavingEstimate, pavingWaText, type PavingType } from "@/lib/pavingPilih";
import { parseMeters } from "@/lib/uditch";
import "./uditch-picker.css";

const QUICK_M2 = ["50", "100", "250"];
const WARNA = { N: "#a9b0ba", M: "#b5523d", H: "#4b515b" } as const;

/** Susunan keping tampak atas; nat = celah putih. */
function Pola({ type, color }: { type: PavingType["key"]; color: keyof typeof WARNA }) {
  const kotak = (w: number, h: number, geser = 0) => {
    const out = [];
    for (let y = 0, r = 0; y < 96; y += h, r++) for (let x = r % 2 ? -geser : 0; x < 130; x += w) out.push(<rect key={`${x}-${y}`} x={x + 1} y={y + 1} width={w - 2} height={h - 2} rx="1.5" />);
    return out;
  };
  const hex = () => {
    const s = 19, w = s * Math.sqrt(3), out = [];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) {
      const cx = c * w + (r % 2 ? w / 2 : 0), cy = r * s * 1.5;
      out.push(<polygon key={`${r}-${c}`} points={[0, 1, 2, 3, 4, 5].map((i) => { const a = Math.PI / 6 + (i * Math.PI) / 3; return `${(cx + (s - 1.2) * Math.cos(a)).toFixed(1)},${(cy + (s - 1.2) * Math.sin(a)).toFixed(1)}`; }).join(" ")} />);
    }
    return out;
  };
  return (
    <svg className="ud-draw ud-pola" viewBox="0 0 130 96" aria-hidden="true" style={{ fill: WARNA[color] }}>
      {type === "hexagon" ? hex() : type === "truepave" ? kotak(44, 22, 22) : type === "fp21" ? kotak(33, 33) : type === "fp30" ? kotak(48, 48) : (
        <>{kotak(65, 48)}{[0, 65].flatMap((x) => [0, 48].flatMap((y) => [0, 1, 2].flatMap((i) => [0, 1].map((j) => <rect key={`${x}${y}${i}${j}`} className="ud-rumput" x={x + 7 + i * 18} y={y + 7 + j * 18} width="14" height="15" rx="2" />))))}</>
      )}
    </svg>
  );
}

export function PavingPicker({ types, whatsapp, pickup, fromAds }: { types: PavingType[]; whatsapp: string; pickup?: number | null; fromAds?: boolean }) {
  const [key, setKey] = useState(types[0].key);
  const [cm, setCm] = useState(6);
  const [warna, setWarna] = useState<keyof typeof WARNA>("N");
  const [luas, setLuas] = useState("");
  const type = types.find((t) => t.key === key) ?? types[0];
  const thick = type.thick.find((t) => t.cm === cm) ?? type.thick[0];
  const color = type.colors.find((c) => c.key === warna) ?? type.colors[0];
  const m2 = parseMeters(luas);
  const e = pavingEstimate(type, thick, color, m2);
  const from = (t: PavingType) => { const p = t.thick.map((x) => x.price).filter((x) => x != null); return p.length ? Math.min(...p) : null; };
  return (
    <div className="ud-pick" id="pilih-paving">
      <div className="ud-top">
        <div aria-live="polite">
          <span className="ud-name">{type.label} {thick.cm} cm, {color.label.toLowerCase()}</span>
          <b className="ud-price">{e.perM2 != null ? <>{rupiah(e.perM2)}<small>/m²</small></> : "Minta harga"}</b>
          <span className="ud-meta">{type.size} · {type.pcsPerM2.toLocaleString("id-ID")} pcs/m²<br />{e.perM2 != null ? "gratis ongkir" : "harga lewat WhatsApp"}</span>
        </div>
        <Pola type={type.key} color={color.key} />
      </div>
      <fieldset>
        <legend>Pilih jenis</legend>
        <div className="ud-sizes ud-jenis">
          {types.map((t) => {
            const p = from(t);
            return (
              <label key={t.key}>
                <input type="radio" name="jenis-paving" value={t.key} checked={t.key === type.key} onChange={() => setKey(t.key)} />
                <b>{t.label}</b>
                <span>{p != null ? `${rupiah(p)}/m²` : "minta harga"}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="ud-dua">
        <fieldset>
          <legend>Tebal</legend>
          <div className="ud-covers">
            {type.thick.map((t) => (
              <label key={t.cm}>
                <input type="radio" name="tebal-paving" value={t.cm} checked={t.cm === thick.cm} onChange={() => setCm(t.cm)} />
                <b>{t.cm} cm</b>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Warna</legend>
          <div className="ud-covers">
            {type.colors.map((c) => (
              <label key={c.key}>
                <input type="radio" name="warna-paving" value={c.key} checked={c.key === color.key} onChange={() => setWarna(c.key)} />
                <b><i className="ud-titik" style={{ background: WARNA[c.key] }} />{c.label}</b>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="ud-length">
        <label htmlFor="ud-luas">Luas area</label>
        <div>
          <span className="ud-input">
            <input id="ud-luas" inputMode="decimal" value={luas} onChange={(ev) => setLuas(ev.target.value)} placeholder="65" maxLength={9} />
            <i>m²</i>
          </span>
          {QUICK_M2.map((m) => <button key={m} type="button" aria-pressed={luas === m} onClick={() => setLuas(luas === m ? "" : m)}>{m} m²</button>)}
        </div>
        {luas.trim() && m2 == null && <small>Isi dengan angka, contoh 65 atau 65,5.</small>}
      </div>
      {m2 != null && (
        <p className="ud-total" aria-live="polite">
          <span>Sekitar {e.pcs!.toLocaleString("id-ID")} pcs<small>tambah cadangan ± 5% untuk potongan tepi</small></span>
          <b>{e.total != null ? `± ${rupiah(e.total)}` : "Dihitung di penawaran"}</b>
        </p>
      )}
      {pickup != null && <p className="ud-ambil">Ambil sendiri di pabrik: <b>mulai {rupiah(pickup)}/m²</b></p>}
      <div className="ud-cta">
        <p><b>Harga masih bisa kurang.</b> Kirim luas dan lokasi proyek untuk mendapatkan penawaran terbaik.</p>
        <a className="btn btn-primary" href={waLink(whatsapp, pavingWaText(type, thick, color, m2, fromAds))} target="_blank" rel="noopener noreferrer">
          Dapatkan penawaran {type.label.toLowerCase()}
        </a>
      </div>
    </div>
  );
}
