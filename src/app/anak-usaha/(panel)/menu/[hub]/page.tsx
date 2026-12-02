// Menu ubin per bagian Anak Perusahaan: Ekspedisi Istana Block, Proyek U-Ditch, IBN.
import Link from "next/link";
import { notFound } from "next/navigation";
import { ZahirTiles } from "@/components/erp/ZahirTiles";
import { BackLink } from "@/components/erp/ui";
import { requireAnak } from "@/lib/auth";
import { ANAK_HUBS, anakHub } from "@/lib/erp/anakMenu";
import { can } from "@/lib/roles";

export async function generateMetadata({ params }: { params: Promise<{ hub: string }> }) {
  const h = anakHub((await params).hub);
  return { title: h ? h.title : "Menu" };
}

export default async function AnakHubPage({ params }: { params: Promise<{ hub: string }> }) {
  const hub = anakHub((await params).hub);
  if (!hub) notFound();
  const me = await requireAnak(...hub.perms);
  const allowed = ANAK_HUBS.filter((h) => h.perms.some((p) => can(me.roles, p)));
  return (
    <div className="zt-page">
      <div className="zt-crumb">
        <BackLink href="/anak-usaha">Ringkasan Anak Perusahaan</BackLink>
        <span className="zt-crumb-sep" aria-hidden="true">·</span>
        <Link href="/internal" className="back-link">Semua aplikasi</Link>
      </div>
      <header className="zt-head">
        <span className="zt-kicker">ANAK PERUSAHAAN</span>
        <h1>{hub.title}</h1>
        <p>{hub.sub}</p>
      </header>
      {allowed.length > 1 && (
        <nav className="zt-tabs" aria-label="Bagian Anak Perusahaan">
          {allowed.map((h) => (
            <Link key={h.slug} href={`/anak-usaha/menu/${h.slug}`} aria-current={h.slug === hub.slug ? "page" : undefined}>
              {h.title}
            </Link>
          ))}
        </nav>
      )}
      <section className="zt-section is-bare">
        <ZahirTiles tiles={hub.tiles} />
      </section>
    </div>
  );
}
