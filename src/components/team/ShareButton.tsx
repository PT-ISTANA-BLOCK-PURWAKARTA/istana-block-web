"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Icon } from "@/components/panel/Icon";

const ShareDialog = dynamic(() => import("./ShareDialog"), { ssr: false });

/** "Kirim ke tim": pilih grup/orang lalu kirim tautan dokumen, tanpa meninggalkan halaman. Tanpa `href` = halaman yang sedang dibuka. */
export function ShareButton({ href, className = "btn btn-ghost btn-sm", label = "Kirim ke tim", note }: { href?: string; className?: string; label?: string; /** Isi awal catatan. */ note?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`${className} no-print`} onClick={() => setOpen(true)}><Icon name="send" size={15} /> {label}</button>
      {open && <ShareDialog title={label} initialNote={note} href={href ?? window.location.pathname + window.location.search} onClose={() => setOpen(false)} />}
    </>
  );
}
