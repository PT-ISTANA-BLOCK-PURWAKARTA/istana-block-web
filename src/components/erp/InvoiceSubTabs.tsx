// Sub-tab di tab Invoice (Penjualan): Invoice biasa / DO toko-material (tempo) — 10/12/2026.
import Link from "next/link";

export function InvoiceSubTabs({ active }: { active: "invoice" | "do" }) {
  return (
    <nav className="zt-tabs" aria-label="Jenis">
      <Link href="/akuntansi/dokumen/invoice" aria-current={active === "invoice" ? "page" : undefined}>Invoice</Link>
      <Link href="/akuntansi/dokumen/invoice/do" aria-current={active === "do" ? "page" : undefined}>DO toko / material</Link>
    </nav>
  );
}
