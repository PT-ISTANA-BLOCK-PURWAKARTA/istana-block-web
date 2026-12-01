// Kas Masuk / Kas Keluar IBN gaya Zahir (sama dengan Kas U-Ditch): banyak rincian sekali Rekam, tiap baris memilih akun IBN.
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { UditchKasForm } from "@/components/erp/anak/UditchKasForm";
import { getDb } from "@/db";
import { requireAnak } from "@/lib/auth";
import { today } from "@/lib/erp/util";
import { IBN_ACCOUNTS, IBN_PICS, ibnAkunFor } from "@/lib/ops/ibnCash";
import { can } from "@/lib/roles";
import { saveIbnKas } from "../actions";

export const metadata = { title: "Kas IBN" };
export const dynamic = "force-dynamic";

export default async function IbnKas({ searchParams }: { searchParams: Promise<{ jenis?: string; ok?: string; total?: string }> }) {
  const user = await requireAnak("uditch", "keuangan");
  if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) notFound();
  const sp = await searchParams;
  const kind = sp.jenis === "masuk" ? "masuk" : "keluar";
  const db = await getDb();
  const parties = await db.all<{ party: string }>(sql`select party, max(entry_date) d from ops_ibn_cash where coalesce(party, '') <> '' group by lower(party) order by d desc limit 300`);
  return (
    <>
      {sp.ok && <p className="alert alert-ok" role="status" style={{ marginBottom: 12 }}>Terekam: {sp.ok} baris{sp.total ? ` · Rp${Number(sp.total).toLocaleString("id-ID")}` : ""} di Buku Kas IBN.</p>}
      <UditchKasForm
        key={`${kind}-${sp.ok ?? ""}`}
        kind={kind}
        today={today()}
        unit="IBN"
        base="/anak-usaha/ibn"
        action={saveIbnKas}
        catLabel="Akun"
        accounts={IBN_ACCOUNTS.map((a) => ({ value: a.key, label: a.label }))}
        categories={ibnAkunFor(kind).map((a) => ({ code: a.code, label: a.label, group: a.group }))}
        parties={parties.map((p) => p.party)}
        pics={[...IBN_PICS]}
      />
    </>
  );
}
