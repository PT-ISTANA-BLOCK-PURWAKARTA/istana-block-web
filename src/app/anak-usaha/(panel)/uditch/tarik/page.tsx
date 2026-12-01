// Tarik tunai U-Ditch: TF Lina → Cash Lina, otomatis dua baris (permintaan pemilik 01/12/2026).
import { notFound } from "next/navigation";
import { TarikTunaiForm } from "@/components/erp/anak/TarikTunaiForm";
import { ZahirPage } from "@/components/erp/ZahirPage";
import { requireAnak } from "@/lib/auth";
import { today } from "@/lib/erp/util";
import { UDITCH_PICS } from "@/lib/ops/uditch";
import { can } from "@/lib/roles";
import { saveTarikUditch } from "./actions";

export const metadata = { title: "Tarik tunai U-Ditch" };

export default async function TarikUditch() {
  const user = await requireAnak("uditch", "keuangan");
  if (!can(user.roles, "keuangan") && !can(user.roles, "uditch")) notFound();
  return (
    <ZahirPage title="Tarik Tunai U-Ditch" sub="Ambil uang dari rekening (ATM / teller) ke kas laci Lina." hub="/anak-usaha/menu/uditch">
      <TarikTunaiForm action={saveTarikUditch} from="TF Lina (rekening)" to="Cash Lina (kas laci)" back="/anak-usaha/uditch" today={today()} pics={[...UDITCH_PICS]} />
    </ZahirPage>
  );
}
