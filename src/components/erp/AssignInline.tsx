"use client";

// Tugaskan sopir & armada langsung dari baris "Kirim ke-n" di invoice, tanpa pindah halaman (28/12/2026).
import { createContext, useContext, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { assignFromInvoice } from "@/app/operasional/actions/deliveries";
import type { AssignOption } from "@/lib/ops/assignOptions";

type Options = { drivers: AssignOption[]; vehicles: AssignOption[] };
const Ctx = createContext<Options>({ drivers: [], vehicles: [] });

/** Daftar sopir & armada dikirim sekali untuk seluruh halaman, bukan per baris. */
export const AssignProvider = ({ options, children }: { options: Options; children: React.ReactNode }) => <Ctx.Provider value={options}>{children}</Ctx.Provider>;

const text = (o: AssignOption) => (o.hint ? `${o.label} (${o.hint})` : o.label);

export function AssignInline({ id, number, driverId, vehicleId }: { id: string; number: string; driverId: string | null; vehicleId: string | null }) {
  const { drivers, vehicles } = useContext(Ctx);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [driver, setDriver] = useState(driverId ?? "");
  const [vehicle, setVehicle] = useState(vehicleId ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  if (!open) return <button type="button" className={`inv-ship-btn${driverId ? "" : " is-todo"}`} onClick={() => { setDriver(driverId ?? ""); setVehicle(vehicleId ?? ""); setErr(null); setOpen(true); }}>{driverId ? "Ganti sopir" : "Tugaskan sopir"}</button>;
  const save = () => start(async () => {
    const res = await assignFromInvoice(id, driver, vehicle);
    if (res.error) return setErr(res.error);
    setOpen(false);
    router.refresh();
  });
  return (
    <span className="inv-assign">
      <select value={driver} onChange={(e) => setDriver(e.target.value)} aria-label={`Sopir ${number}`} disabled={busy}><option value="">Pilih sopir</option>{drivers.map((o) => <option key={o.value} value={o.value}>{text(o)}</option>)}</select>
      <select value={vehicle} onChange={(e) => setVehicle(e.target.value)} aria-label={`Kendaraan ${number}`} disabled={busy}><option value="">Kendaraan (boleh nanti)</option>{vehicles.map((o) => <option key={o.value} value={o.value}>{text(o)}</option>)}</select>
      <button type="button" className="btn btn-blue btn-sm" disabled={busy || (!driver && !driverId)} onClick={save}>{busy ? "Menyimpan…" : "Tugaskan"}</button>
      <button type="button" className="link-btn" disabled={busy} onClick={() => setOpen(false)}>Batal</button>
      {err && <span className="inv-assign-err" role="alert">{err}</span>}
    </span>
  );
}
