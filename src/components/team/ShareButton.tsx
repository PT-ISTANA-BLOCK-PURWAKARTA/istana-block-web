"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Icon } from "@/components/panel/Icon";

const ShareDialog = dynamic(() => import("./ShareDialog"), { ssr: false });

/** "Kirim ke tim": pilih grup/orang lalu kirim tautan dokumen, tanpa meninggalkan halaman. Tanpa `href` = halaman yang sedang dibuka. */
export function ShareButton({ href, className = "btn btn-ghost btn-sm" }: { href?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`${className} no-print`} onClick={() => setOpen(true)}><Icon name="send" size={15} /> Kirim ke tim</button>
      {open && <ShareDialog href={href ?? window.location.pathname + window.location.search} onClose={() => setOpen(false)} />}
    </>
  );
}
