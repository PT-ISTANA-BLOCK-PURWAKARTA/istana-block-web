// Halaman menu ubin per bagian Keuangan: Data-Data, Buku Besar, Penjualan, Pembelian, Kas & Bank, Persediaan, Lainnya.
import Link from "next/link";
import { notFound } from "next/navigation";
import { ZahirTiles } from "@/components/erp/ZahirTiles";
import { BackLink } from "@/components/erp/ui";
import { requireModule } from "@/lib/auth";
import { HUBS, hubBySlug } from "@/lib/erp/zahirMenu";

export async function generateMetadata({ params }: { params: Promise<{ hub: string }> }) {
  const h = hubBySlug((await params).hub);
  return { title: h ? h.title : "Menu" };
}

export default async function HubPage({ params }: { params: Promise<{ hub: string }> }) {
  await requireModule("keuangan");
  const hub = hubBySlug((await params).hub);
  if (!hub) notFound();
  return (
    <div className="zt-page">
      <div className="zt-crumb">
        <BackLink href="/akuntansi">Dashboard Keuangan</BackLink>
        <span className="zt-crumb-sep" aria-hidden="true">·</span>
        <Link href="/internal" className="back-link">Semua aplikasi</Link>
      </div>
      <header className="zt-head">
        <span className="zt-kicker">KEUANGAN &amp; AKUNTANSI</span>
        <h1>{hub.title}</h1>
        <p>{hub.sub}</p>
      </header>
      <nav className="zt-tabs" aria-label="Bagian Keuangan">
        {HUBS.map((h) => (
          <Link key={h.slug} href={`/akuntansi/menu/${h.slug}`} aria-current={h.slug === hub.slug ? "page" : undefined}>
            {h.title}
          </Link>
        ))}
      </nav>
      <section className="zt-section is-bare">
        <ZahirTiles tiles={hub.tiles} />
      </section>
    </div>
  );
}
