"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";

/** Muat ulang daftar email (email baru dari Email Routing langsung tersimpan; tombol ini menarik daftar terbaru). */
export function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={() => start(() => router.refresh())} disabled={pending} title="Muat ulang kotak masuk">
      {pending ? "Memuat…" : "↻ Refresh"}
    </button>
  );
}
