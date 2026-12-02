// Ringkasan Anak Perusahaan: panel terstruktur per unit usaha sesuai hak akses akun ini
// (PIC Kendaraan hanya Ekspedisi, PIC U-Ditch hanya Proyek U-Ditch & IBN, Keuangan & pemilik semuanya).
import Link from "next/link";
import { ZahirTiles } from "@/components/erp/ZahirTiles";
import { requireModule } from "@/lib/auth";
import { ANAK_HUBS } from "@/lib/erp/anakMenu";
import { can } from "@/lib/roles";

export const metadata = { title: "Ringkasan" };

const UNIT_KICKER: Record<string, string> = {
  ekspedisi: "UNIT EKSPEDISI · PIC KENDARAAN",
  uditch: "UNIT PROYEK U-DITCH · PIC LINA",
  ibn: "CV. ISTANA BANGUN NUSANTARA",
};

export default async function AnakUsaha() {
  const me = await requireModule("anak");
  const hubs = ANAK_HUBS.filter((h) => h.perms.some((p) => can(me.roles, p)));
  return (
    <div className="zt-page">
      <nav className="zt-crumb" aria-label="Navigasi">
        <Link href="/internal" className="back-link">← Semua aplikasi</Link>
      </nav>
      <header className="zt-head">
        <span className="zt-kicker">ANAK PERUSAHAAN</span>
        <h1>Ringkasan Unit Usaha</h1>
        <p>Pembukuan, armada, stok bahan baku, dan transaksi tiap anak perusahaan — terpisah dari operasional pabrik utama.</p>
      </header>
      <div className="zt-sections">
        {hubs.map((hub) => (
          <section key={hub.slug} className="zt-section">
            <header className="zt-section-head">
              <div>
                <span className="zt-kicker">{UNIT_KICKER[hub.slug] ?? "UNIT USAHA"}</span>
                <h2><span className="zt-unit-hex" aria-hidden="true" />{hub.title}</h2>
                <p>{hub.sub}</p>
              </div>
              <Link href={`/anak-usaha/menu/${hub.slug}`} className="zt-count">
                {hub.tiles.length} menu →
              </Link>
            </header>
            <ZahirTiles tiles={hub.tiles} />
          </section>
        ))}
      </div>
    </div>
  );
}
