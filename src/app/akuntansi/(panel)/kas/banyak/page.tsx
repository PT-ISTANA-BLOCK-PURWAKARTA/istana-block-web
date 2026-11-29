// Kas IB · Input banyak transaksi sekaligus (gaya Zahir). Tiap baris = satu Kas Masuk / Kas Keluar dengan SATU akun lawan
// (keputusan pemilik 29/11/2026), langsung direkam & dijurnal dengan nomor CR…/CD… berikutnya.
import { CashBatchForm } from "@/components/erp/CashBatchForm";
import { BackLink, PageHead } from "@/components/erp/ui";
import { getDb } from "@/db";
import { requireModule } from "@/lib/auth";
import { cashPickers } from "@/lib/erp/cashList";
import { pickLists } from "@/lib/erp/server";
import { today } from "@/lib/erp/util";

export const metadata = { title: "Input banyak transaksi kas" };
export const dynamic = "force-dynamic";

export default async function KasBanyak({ searchParams }: { searchParams: Promise<{ jenis?: string }> }) {
  await requireModule("keuangan");
  const sp = await searchParams;
  const db = await getDb();
  const [lists, pickers] = await Promise.all([pickLists(db), cashPickers(db)]);
  return (
    <>
      <BackLink href={`/akuntansi/kas?jenis=${sp.jenis === "masuk" ? "masuk" : "keluar"}`}>Daftar kas</BackLink>
      <PageHead title="Input banyak transaksi kas" sub="Isi beberapa Kas Masuk / Kas Keluar sekaligus lalu Rekam. Tiap transaksi memakai satu akun kas/bank dan satu akun lawan; nomor CR…/CD… dibuat otomatis berurutan." />
      <CashBatchForm
        today={today()}
        defaultKind={sp.jenis === "masuk" ? "masuk" : "keluar"}
        cashAccounts={lists.pick((a) => a.group === "kas_bank")}
        accounts={lists.pick((a) => a.group !== "kas_bank")}
        contacts={pickers.contacts.map((c) => ({ id: c.id, code: c.code, name: c.name }))}
      />
    </>
  );
}
