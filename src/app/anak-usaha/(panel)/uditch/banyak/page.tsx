// Operational U-Ditch · Input banyak transaksi sekaligus (gaya Zahir). Satu transaksi boleh dibayar dari 2 sumber dana.
import Link from "next/link";
import { UditchBatchForm } from "@/components/erp/anak/UditchBatchForm";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { requireAnak } from "@/lib/auth";
import { today } from "@/lib/erp/util";
import { categoriesFor, UDITCH_ACCOUNTS, UDITCH_GROUPS, UDITCH_PICS } from "@/lib/ops/uditch";
import { can } from "@/lib/roles";
import { notFound } from "next/navigation";

export const metadata = { title: "Input banyak · Operational U-Ditch" };
export const dynamic = "force-dynamic";

export default async function UditchBanyak() {
  const user = await requireAnak("uditch", "keuangan");
  if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) notFound();
  const cat = (d: "masuk" | "keluar") => categoriesFor(d).map((c) => ({ value: c.code, label: `${c.code} · ${c.label}`, group: UDITCH_GROUPS[c.group as keyof typeof UDITCH_GROUPS] }));
  return (
    <ZahirPage
      title="Input banyak transaksi"
      sub={<>Isi beberapa transaksi buku kas U-Ditch lalu simpan sekaligus. Satu transaksi bisa dibayar dari <b>2 sumber dana</b> (mis. sebagian TF Lina, sebagian Cash Lina) — tersimpan 2 baris dengan keterangan yang sama.</>}
      hub="/anak-usaha/uditch"
      actions={<Link href="/anak-usaha/uditch" className="btn btn-ghost btn-sm">Buka Operational U-Ditch</Link>}
    >
      <UditchBatchForm
        today={today()}
        accounts={UDITCH_ACCOUNTS.map((a) => ({ value: a.key, label: a.label }))}
        categoriesIn={cat("masuk")}
        categoriesOut={cat("keluar")}
        pics={[...UDITCH_PICS]}
      />
    </ZahirPage>
  );
}
