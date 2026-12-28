import { redirect } from "next/navigation";

/** Surat jalan hanya di Keuangan (pemilik 28/12/2026); penugasan sopir tetap di Pengiriman. */
export default function Dipindah() {
  redirect("/akuntansi/dokumen/surat-jalan?tab=arsip");
}
