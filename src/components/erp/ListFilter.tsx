// Kolom cari & filter daftar yang seragam dengan Invoice Penjualan (permintaan pemilik 30/12/2026):
// cari, rentang tanggal DD/MM/YYYY, pilihan, Tampilkan, dan Hapus filter. Semua lewat GET supaya alamatnya bisa disalin.
import Link from "next/link";
import { TanggalInput } from "./TanggalInput";

export type FilterSelect = { name: string; label: string; all: string; value?: string; options: { value: string; label: string }[] };

export function ListFilter({ q, placeholder, from, to, names = ["from", "to"], single, selects = [], hidden = {}, extra, reset, active, note }: {
  q?: string;
  placeholder: string;
  from?: string;
  to?: string;
  /** Nama parameter tanggal; `single` = hanya satu tanggal (nama kedua). */
  names?: [string, string];
  single?: string;
  selects?: FilterSelect[];
  hidden?: Record<string, string>;
  extra?: React.ReactNode;
  /** Alamat tanpa filter; tombolnya tampil bila `active`. */
  reset?: string;
  active?: boolean;
  note?: React.ReactNode;
}) {
  // Kunci = isi filter: setelah "Hapus filter" kotaknya ikut kosong (nilai awal hanya dibaca sekali).
  const key = JSON.stringify([q, from, to, hidden, selects.map((s) => s.value)]);
  return (
    <form key={key} className="filter-bar no-print" method="get">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input name="q" defaultValue={q} placeholder={placeholder} aria-label="Cari" />
      {single ? (
        <><span className="tgl-sep">{single}</span><TanggalInput name={names[1]} defaultValue={to} label={single} /></>
      ) : (
        <><TanggalInput name={names[0]} defaultValue={from} label="Dari tanggal" /><span className="tgl-sep">s.d.</span><TanggalInput name={names[1]} defaultValue={to} label="Sampai tanggal" /></>
      )}
      {selects.map((s) => (
        <select key={s.name} name={s.name} defaultValue={s.value ?? ""} aria-label={s.label}>
          <option value="">{s.all}</option>
          {s.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ))}
      {extra}
      <button className="btn btn-ghost btn-sm">Tampilkan</button>
      {reset && active && <Link href={reset} className="link-btn small">Hapus filter</Link>}
      {note && <span className="muted small">{note}</span>}
    </form>
  );
}
