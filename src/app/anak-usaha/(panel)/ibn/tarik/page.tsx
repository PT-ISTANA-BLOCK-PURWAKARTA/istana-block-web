// Tarik tunai IBN: Rekening IBN → Kas IBN, otomatis dua baris (permintaan pemilik 01/12/2026).
import { notFound } from "next/navigation";
import { TarikTunaiForm } from "@/components/erp/anak/TarikTunaiForm";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { requireAnak } from "@/lib/auth";
import { today } from "@/lib/erp/util";
import { IBN_PICS } from "@/lib/ops/ibnCash";
import { can } from "@/lib/roles";
import { saveTarikIbn } from "../../uditch/tarik/actions";

export const metadata = { title: "Tarik tunai IBN" };

export default async function TarikIbn() {
  const user = await requireAnak("uditch", "keuangan");
  if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) notFound();
  return (
    <ZahirPage title="Tarik Tunai IBN" sub="Ambil uang dari rekening IBN (ATM / teller) ke Kas IBN." hub="/anak-usaha/menu/ibn">
      <TarikTunaiForm action={saveTarikIbn} from="Rekening IBN (TF)" to="Kas IBN (tunai)" back="/anak-usaha/ibn" today={today()} pics={[...IBN_PICS]} />
    </ZahirPage>
  );
}
