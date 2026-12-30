// Rincian kiriman satu invoice, sama dengan kartu invoice app kirim: Kirim ke-n · PO (status) · barang · sopir · Surat jalan · Ubah, lalu sisanya.
import { PrintLink } from "@/components/docs/PrintLink";
import Link from "next/link";
import { AssignInline } from "@/components/erp/AssignInline";
import type { InvoiceShipping, InvoiceTrip } from "@/lib/erp/invoiceTrips";

const KIRIM_APP = "https://app.kirimistanablock.com";
const tgl = (d: string) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "");
const LAST = 5;

function Trip({ t, no }: { t: InvoiceTrip; no: number }) {
  return (
    <div className={t.batal ? "inv-trip is-batal" : "inv-trip"}>
      <b>Kirim ke-{no} · {t.po}</b> ({t.status}) · {t.load || "rincian barang tidak tercatat"}{t.who && ` · ${t.who}`}{t.date && ` · ${tgl(t.date)}`}
      {!t.batal && <>
        <PrintLink href={t.print} title={`Surat jalan ${t.number}`} className="inv-ship-btn" plain>Surat jalan {t.number}</PrintLink>
        {t.edit ? <Link href={t.edit} className="inv-ship-btn is-edit" prefetch={false}>Ubah</Link> : t.from === "kirim" && <a href={KIRIM_APP} target="_blank" rel="noreferrer" className="inv-ship-btn is-edit" title="PO ini dibuat di app kirim, jadi diubah di sana">Ubah di app kirim</a>}
        {t.assign && <AssignInline {...t.assign} number={t.number} />}
      </>}
    </div>
  );
}

export function InvoiceShips({ ship }: { ship: InvoiceShipping }) {
  if (!ship.trips.length) return null;
  const cut = ship.trips.length > LAST + 2 ? ship.trips.length - LAST : 0;
  return (
    <div className="inv-ships">
      {cut > 0 && <details><summary>Lihat {cut} kiriman sebelumnya (ke-1 s.d. ke-{cut})</summary>{ship.trips.slice(0, cut).map((t, i) => <Trip key={t.key} t={t} no={i + 1} />)}</details>}
      {ship.trips.slice(cut).map((t, i) => <Trip key={t.key} t={t} no={cut + i + 1} />)}
      {ship.rest.length > 0 && <div className="inv-ship-sisa">{ship.rest.map((r) => `${r.name}: sisa ${r.left.toLocaleString("id-ID")} dari ${r.quantity.toLocaleString("id-ID")} ${r.unit}`).join(" · ")}</div>}
      {!ship.elsewhere && <div className="small">Sisa kirim tidak bisa dihitung: rincian app kirim tidak terbaca atau barang di invoice ini berbeda dengan di sana.</div>}
    </div>
  );
}
