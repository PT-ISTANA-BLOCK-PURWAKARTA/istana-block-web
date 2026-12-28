import { redirect } from "next/navigation";

/** Penawaran hanya di Keuangan (pemilik 28/12/2026). */
export default function Dipindah() {
  redirect("/akuntansi/dokumen/penawaran");
}
