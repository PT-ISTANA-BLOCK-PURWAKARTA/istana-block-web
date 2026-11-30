// Operational U-Ditch · Kas Keluar / Kas Masuk gaya Zahir (seperti Kas Keuangan): banyak rincian sekali Rekam.
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { UditchKasForm } from "@/components/erp/anak/UditchKasForm";
import { getDb } from "@/db";
import { requireAnak } from "@/lib/auth";
import { today } from "@/lib/erp/util";
import { categoriesFor, UDITCH_ACCOUNTS, UDITCH_GROUPS, UDITCH_PICS } from "@/lib/ops/uditch";
import { can } from "@/lib/roles";

export const metadata = { title: "Kas U-Ditch" };
export const dynamic = "force-dynamic";

export default async function UditchKas({ searchParams }: { searchParams: Promise<{ jenis?: string; ok?: string; total?: string }> }) {
  const user = await requireAnak("uditch", "keuangan");
  if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) notFound();
  const sp = await searchParams;
  const kind = sp.jenis === "masuk" ? "masuk" : "keluar";
  const db = await getDb();
  const parties = await db.all<{ party: string }>(sql`select party, max(entry_date) d from ops_uditch_entries where coalesce(party, '') <> '' group by lower(party) order by d desc limit 300`);
  return (
    <>
      {sp.ok && <p className="alert alert-ok" role="status" style={{ marginBottom: 12 }}>Terekam: {sp.ok} baris{sp.total ? ` · Rp${Number(sp.total).toLocaleString("id-ID")}` : ""} di Operational U-Ditch.</p>}
      <UditchKasForm
        key={`${kind}-${sp.ok ?? ""}`}
        kind={kind}
        today={today()}
        accounts={UDITCH_ACCOUNTS.map((a) => ({ value: a.key, label: a.label }))}
        categories={categoriesFor(kind).map((c) => ({ code: c.code, label: c.label, group: UDITCH_GROUPS[c.group as keyof typeof UDITCH_GROUPS] }))}
        parties={parties.map((p) => p.party)}
        pics={[...UDITCH_PICS]}
      />
    </>
  );
}
