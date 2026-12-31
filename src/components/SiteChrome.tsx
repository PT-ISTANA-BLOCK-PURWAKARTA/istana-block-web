import { INAPROC_URL } from "@/lib/inaproc";
import Link from "next/link";
import { NavLinks } from "./NavLinks";
import { MobileMenuTrigger, TelegramMobileNav } from "./MobileNav";
import { HexDivider } from "./HexDivider";
import { socialLinks, type Settings } from "@/lib/settings";
import { telLink, waLink } from "@/lib/format";

export function SiteHeader({ s }: { s: Settings }) {
  const waHref = waLink(s.whatsapp, "Halo Istana Block, saya mau minta penawaran.");
  return (
    <header className="site-header">
      <a href="#isi" className="skip-link">Langsung ke isi</a>
      <div className="wrap">
        <Link prefetch={false} href="/" className="brand" aria-label={`${s.company_name}, ke beranda`}>
          <img
            src="/brand/logo-istana-block.webp"
            srcSet="/brand/logo-istana-block-300.webp 300w, /brand/logo-istana-block.webp 501w"
            sizes="147px"
            alt="Istana Block Purwakarta"
            width={147}
            height={44}
            className="brand-logo"
          />
        </Link>
        <nav aria-label="Menu utama" className="main-nav">
          <NavLinks />
          <a className="btn btn-primary btn-sm" href={waHref} target="_blank" rel="noopener">
            Minta penawaran
          </a>
        </nav>
        <div className="mobile-head-actions">
          <a className="btn btn-primary btn-sm mobile-cta" href={waHref} target="_blank" rel="noopener">
            Penawaran
          </a>
          <MobileMenuTrigger />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ s }: { s: Settings }) {
  const year = new Date().getFullYear();
  const waHref = waLink(s.whatsapp, "Halo Istana Block, saya mau minta penawaran.");
  const telHref = telLink(s.phone);
  return (
    <>
      <div style={{ marginTop: 40 }}>
        <HexDivider seed={11} />
      </div>
      <footer className="site-footer hexpat" id="kontak">
        <div className="wrap">
          <div className="footer-brand">
            <img
            src="/brand/logo-istana-block-putih.webp"
            srcSet="/brand/logo-istana-block-putih-300.webp 300w, /brand/logo-istana-block-putih.webp 501w"
            sizes="174px"
            alt="Istana Block Purwakarta"
            width={174}
            height={52}
          />
            <p>{s.legal_name} · sejak {s.founded_year}. Pabrik paving block, U-Ditch, buis beton, kanstin, dan genteng beton.</p>
          </div>
          <div>
            <b>Pabrik</b>
            <br />
            {s.address}
            <br />
            {s.hours}
            {s.maps_url && (
              <>
                <br />
                <a href={s.maps_url} target="_blank" rel="noopener">Buka di Google Maps</a>
              </>
            )}
          </div>
          <div>
            <b>Hubungi</b>
            <br />
            <a href={waLink(s.whatsapp)} target="_blank" rel="noopener">WhatsApp {s.whatsapp}</a>
            <br />
            <a href={telHref}>Telepon {s.phone}</a>
            <br />
            {s.phone_office && (
              <>
                <a href={telLink(s.phone_office)}>Kantor {s.phone_office}</a>
                <br />
              </>
            )}
            <a href={`mailto:${s.email}`}>{s.email}</a>
            {socialLinks(s.same_as).map((l) => (
              <span key={l.href}><br /><a href={l.href} target="_blank" rel="noopener">{l.label}</a></span>
            ))}
          </div>
          <div>
            <b>Produk &amp; layanan</b>
            <ul className="footer-links">
              <li><Link prefetch={false} href="/produk">Semua produk</Link></li>
              <li><Link prefetch={false} href="/paket-proyek">Paket proyek</Link></li>
              <li><Link prefetch={false} href="/pola-paving">Kalkulator pola paving</Link></li>
              <li><Link prefetch={false} href="/produk/jasa-pasang-paving">Jasa pasang paving</Link></li>
              <li><Link prefetch={false} href="/area-pengiriman">Area pengiriman</Link></li>
              <li><Link prefetch={false} href="/katalog">Katalog produk (PDF)</Link></li>
            </ul>
          </div>
          <div>
            <b>Informasi</b>
            <ul className="footer-links">
              <li><Link prefetch={false} href="/profil">Profil perusahaan</Link></li>
              <li><Link prefetch={false} href="/sertifikat-tkdn">Sertifikat TKDN</Link></li>
              <li><a href={INAPROC_URL} target="_blank" rel="noopener">Katalog INAPROC (LKPP)</a></li>
              <li><Link prefetch={false} href="/sampel">Katalog sampel &amp; QR</Link></li>
              <li><Link prefetch={false} href="/galeri">Galeri proyek</Link></li>
              <li><Link prefetch={false} href="/artikel">Artikel</Link></li>
              <li><Link prefetch={false} href="/kontak">Kontak &amp; lokasi</Link></li>
              <li><Link prefetch={false} href="/privacy-policy">Kebijakan privasi</Link></li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <div className="wrap">
            <span>© {year} {s.legal_name}</span>
            <span>Area kirim: {s.service_area} · <Link prefetch={false} href="/kredit-foto">Kredit foto</Link></span>
          </div>
        </div>
      </footer>
      <TelegramMobileNav
        companyName={s.company_name}
        hours={s.hours}
        phone={s.phone}
        waHref={waHref}
        telHref={telHref}
      />
    </>
  );
}
