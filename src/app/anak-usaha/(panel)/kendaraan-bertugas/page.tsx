// Ekspedisi Istana Block — Kendaraan bertugas: truk yang sedang di jalan & yang dijadwalkan muat (data Operasional, HANYA LIHAT).
// Untuk PIC Kendaraan (Cepi), PIC U-Ditch & IBN (Lina), pimpinan, dan pemilik (keputusan pemilik 07/12/2026).
import { ZahirPage } from "@/components/erp/ZahirPage";
import { getDb } from "@/db";
import { requireAnak } from "@/lib/auth";
import { loadingPlan, type LoadingTrip } from "@/lib/erp/insights";
import { addDays, tgl, today } from "@/lib/erp/util";

export const metadata = { title: "Kendaraan bertugas" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { dijadwalkan: "Dijadwalkan", dimuat: "Sudah dimuat", berangkat: "Berangkat", tiba: "Tiba di tujuan", tertunda: "Tertunda" };

function TripTable({ trips, empty }: { trips: LoadingTrip[]; empty: string }) {
  if (!trips.length) return <p className="muted small">{empty}</p>;
  return (
    <div className="admin-table">
      <table>
        <thead><tr><th>Tanggal</th><th>Kendaraan</th><th>Sopir</th><th>Surat jalan</th><th>Pelanggan / tujuan</th><th>Muatan</th><th>Status</th></tr></thead>
        <tbody>
          {trips.map((t) => (
            <tr key={t.id}>
              <td className="small">{tgl(t.date)}</td>
              <td><b>{t.plate ?? "—"}</b></td>
              <td>{t.driver ?? "—"}</td>
              <td className="small">{t.number}<div className="muted">PO {t.orderNumber}</div></td>
              <td>{t.contactName}<div className="small muted">{t.destination}</div></td>
              <td className="small">{t.lines.map((l) => `${l.name} ${l.qty.toLocaleString("id-ID")} ${l.unit}`).join(" · ") || "—"}</td>
              <td><span className={`badge ${t.posted ? "badge-info" : "badge-off"}`}>{STATUS[t.status] ?? t.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function KendaraanBertugas() {
  await requireAnak("ekspedisi", "uditch");
  const db = await getDb();
  const day = today();
  const trips = await loadingPlan(db, addDays(day, 1));
  const onRoad = trips.filter((t) => t.posted);
  const waiting = trips.filter((t) => !t.posted);
  const trucks = new Set(onRoad.map((t) => t.plate).filter(Boolean)).size;
  return (
    <ZahirPage title="Kendaraan bertugas" sub="Ekspedisi Istana Block: truk yang sedang di jalan dan yang dijadwalkan muat (s.d. besok), diambil dari Operasional. Hanya untuk dilihat — perubahan tetap lewat Operasional." hub="/anak-usaha/menu/ekspedisi">
      <p className="small muted" style={{ marginTop: 0 }}>Diperbarui saat halaman dibuka · {tgl(day)} · {trucks} kendaraan sedang di jalan · {waiting.length} muatan menunggu berangkat</p>
      <h2 style={{ fontSize: 16, margin: "8px 0" }}>Sedang di jalan ({onRoad.length})</h2>
      <TripTable trips={onRoad} empty="Tidak ada kendaraan yang sedang di jalan." />
      <h2 style={{ fontSize: 16, margin: "18px 0 8px" }}>Dijadwalkan / sudah dimuat, belum berangkat ({waiting.length})</h2>
      <TripTable trips={waiting} empty="Tidak ada muatan yang dijadwalkan." />
    </ZahirPage>
  );
}
