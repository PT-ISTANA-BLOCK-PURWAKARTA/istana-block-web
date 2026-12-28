import { redirect } from "next/navigation";

/** Faktur penjualan dihapus dari Operasional (pemilik 28/12/2026): lihat Invoice di Keuangan. */
export default function Dipindah() {
  redirect("/akuntansi/dokumen/invoice");
}
