import { INAPROC_URL } from "@/lib/inaproc";
import type { Metadata } from "next";
import Link from "next/link";
import { ArticleCard } from "@/components/ArticleCard";
import { Calculator } from "@/components/Calculator";
import { CatalogPreviewButton } from "@/components/CatalogModalTrigger";
import { ClientLogos } from "@/components/ClientLogos";
import { FaqList } from "@/components/FaqList";
import { GALLERY, GalleryGrid } from "@/components/Gallery";
import { FeatureReel } from "@/components/FeatureReel";
import { Hex } from "@/components/Hex";
import { HexDivider } from "@/components/HexDivider";
import { HomeSearch } from "@/components/HomeSearch";
import "@/components/home-search.css";
import { JsonLd } from "@/components/JsonLd";
import { ProductCard } from "@/components/ProductCard";
import { responsif } from "@/lib/img";
import { getEnv } from "@/db";
import { imageUrl, rupiah, tanggal, waLink } from "@/lib/format";
import { webSite } from "@/lib/jsonld";
import { listArticleSummaries, listProducts, listTestimonials } from "@/lib/queries";
import { getSettings, parseFaq } from "@/lib/settings";
import { clampDescription, clampTitle } from "@/lib/title";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  const title = clampTitle(s.seo_title);
  const description = clampDescription(s.seo_description);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/" },
    openGraph: {
      title,
      description,
      url: "/",
      images: [
        { url: "/og-default.webp", width: 1200, height: 630, type: "image/webp" },
        { url: "/og-default.jpg", width: 1200, height: 630, type: "image/jpeg" },
      ],
    },
  };
}

const TILE_COLORS = [
  { bg: "var(--oranye-muda)", fg: "var(--oranye-cta-hover)" },
  { bg: "var(--biru-muda)", fg: "var(--biru-tua)" },
  { bg: "var(--abu)", fg: "var(--tinta)" },
];

export default async function Home() {
  const [s, all, reviews, articles, env] = await Promise.all([getSettings(), listProducts(), listTestimonials(), listArticleSummaries(3), getEnv()]);
  const products = all.filter((p) => p.featured && p.category !== "Jasa");
  const faq = parseFaq(s.home_faq);
  const jasa = all.find((p) => p.category === "Jasa");
  const tkdn = all.filter((p) => p.tkdn).slice(0, 3);
  const bestTkdn = tkdn.map((p) => parseFloat((p.tkdn ?? "").replace(",", "."))).filter(Boolean).sort((a, b) => b - a)[0];

  return (
    <>
      {/* WebSite hanya di beranda; LocalBusiness sudah dipasang (site)/layout.tsx dan dirujuk lewat @id. */}
      <JsonLd data={webSite(s, env.SITE_URL)} />
      <section className="wrap hero">
        <div className="hero-text">
          <div className="pills" aria-label="Layanan utama">
            <span className="pill pill-orange">Penjualan produk</span>
            <span className="pill">Jasa pemasangan</span>
            <span className="pill">Supplier proyek</span>
          </div>
          <h1>{s.hero_title}</h1>
          <p className="hero-lead">Paving block, U-Ditch, buis beton, kanstin, dan genteng beton — langsung dari pabrik di Purwakarta.</p>
          <ul className="spec-badges" aria-label="Keunggulan utama">
            <li className="spec-badge">Mutu {s.quality_label} SNI</li>
            <li className="spec-badge spec-badge-accent">Sertifikat TKDN</li>
            <li className="spec-badge">Armada Sendiri</li>
            <li><a className="spec-badge spec-badge-link" href={INAPROC_URL} target="_blank" rel="noopener">Tersedia di INAPROC ↗</a></li>
          </ul>
          <div className="actions">
            <a className="btn btn-primary" href={waLink(s.whatsapp, "Halo Istana Block, saya mau minta penawaran.")} target="_blank" rel="noopener">
              Minta penawaran via WhatsApp
            </a>
            <Link className="btn btn-ghost" href="/produk">Lihat harga</Link>
            <CatalogPreviewButton whatsapp={s.whatsapp} label="Lihat katalog (PDF)" />
          </div>
        </div>
        <div className="hero-art">
          <div className="back hex hexpat-light" aria-hidden="true" />
          <Hex size={92} color="#FE5722" className="deco deco-lg" style={{ left: 6, bottom: 30, transform: "rotate(-8deg)" }} />
          <Hex size={54} color="#B5B4AF" className="deco" style={{ left: 70, top: 26, transform: "rotate(5deg)" }} />
          <Hex size={40} color="#254186" className="deco" style={{ right: 30, bottom: 96, transform: "rotate(-4deg)" }} />
          <figure className="hex">
            {/* Satu-satunya gambar LCP beranda. Lebar tampil = tinggi figure x rasio (cover): 554px desktop, 277px ponsel. */}
            <img src="/img/pabrik/pabrik-mesin-paving.webp" {...responsif("/img/pabrik/pabrik-mesin-paving.webp", "(max-width: 720px) 277px, 554px")} alt="Mesin cetak paving di pabrik Istana Block Purwakarta dengan paving yang baru dicetak" width={1600} height={1334} fetchPriority="high" decoding="async" />
          </figure>
          {/* Rating tampil hanya bila tertaut ke profil Google yang nyata (maps_url); angka tanpa tautan tidak bisa dicek pembeli. */}
          {s.google_rating && s.google_review_count && s.maps_url && (
            <a className="chip" href={s.maps_url} target="_blank" rel="noopener">
              <b>
                {s.google_rating} <span style={{ color: "var(--oranye)", fontSize: "inherit" }}>★</span>
              </b>
              <span>{s.google_review_count} ulasan Google</span>
            </a>
          )}
        </div>
      </section>

      <section className="wrap home-search-band" aria-label="Pencarian cepat situs">
        <HomeSearch whatsapp={s.whatsapp} />
      </section>

      <section className="wrap" aria-label="Keunggulan">
        <div className="proof">
          {[
            { big: bestTkdn ? `TKDN hingga ${String(bestTkdn).replace(".", ",")}%` : "Bersertifikat TKDN", small: "sertifikat Kemenperin", c: "#FE5722" },
            { big: s.quality_label, small: "mutu beton, berstandar SNI", c: "#254186" },
            { big: "Armada sendiri", small: "truk crane & flatbed", c: "#B5B4AF" },
            { big: `Sejak ${s.founded_year}`, small: "pabrik di Pasawahan, Purwakarta", c: "#0E2A6B" },
          ].map((x) => (
            <div key={x.big}>
              <Hex size={16} color={x.c} />
              <p>
                <b>{x.big}</b>
                <span>{x.small}</span>
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="wrap" aria-label="Klien" style={{ paddingTop: 16 }}>
        <ClientLogos />
      </section>

      <section className="wrap reel-section" aria-labelledby="reel-title">
        <div className="section-head" style={{ marginBottom: 24 }}>
          <h2 id="reel-title">Hitung, cek harga, pesan — langsung dari sini.</h2>
          <p className="muted small">Lihat cara memakai kalkulator paving dan daftar harga dalam 20 detik.</p>
        </div>
        <FeatureReel />
        <nav className="reel-links" aria-label="Coba fiturnya">
          <a href="#kalkulator"><Hex size={14} color="#FE5722" />Coba kalkulator paving</a>
          <Link href="/produk/u-ditch#harga"><Hex size={14} color="#254186" />Lihat daftar harga</Link>
          <a href={waLink(s.whatsapp, "Halo Istana Block, saya mau minta penawaran.")} target="_blank" rel="noopener"><Hex size={14} color="#B5B4AF" />Chat admin via WhatsApp</a>
        </nav>
      </section>

      <section className="wrap section" id="produk">
        <div className="section-head">
          <h2>Produk dan harga mulai</h2>
          <p className="muted small">Belum termasuk ongkir. Harga per ukuran ada di halaman produk.</p>
        </div>
        <div className="grid-cards">
          {products.map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </div>
        <div className="swatches">
          <b>Warna paving:</b>
          <span className="swatch"><i className="hex" style={{ background: "#2C2B29" }} />Hitam</span>
          <span className="swatch"><i className="hex" style={{ background: "#B5B4AF" }} />Abu natural</span>
          <span className="swatch"><i className="hex" style={{ background: "#9C4A3A" }} />Merah</span>
        </div>
      </section>

      <div style={{ marginTop: 32 }}>
        <HexDivider seed={3} />
      </div>
      <section className="calc-band hexpat" id="kalkulator">
        <div className="wrap">
          <div className="calc-intro">
            <h2>Hitung kebutuhan paving</h2>
            <p>Isi ukuran area untuk estimasi jumlah paving siap kirim ke WhatsApp.</p>
            <div className="spec-badges spec-badges-dark">
              <span className="spec-badge">+5% cadangan tepi</span>
              <span className="spec-badge">Hitung pola &amp; kanstin</span>
            </div>
            <Link href="/pola-paving" className="btn btn-ghost" style={{ alignSelf: "flex-start", borderColor: "#fff", color: "#fff" }}>Buka kalkulator pola &amp; warna →</Link>
            <div style={{ display: "flex", gap: 10, marginTop: 12 }} aria-hidden="true">
              <Hex size={56} color="#FE5722" />
              <Hex size={56} color="#B5B4AF" style={{ marginTop: 31 }} />
              <Hex size={56} color="#254186" />
            </div>
          </div>
          <Calculator whatsapp={s.whatsapp} />
        </div>
      </section>
      <HexDivider flip seed={8} />

      <section className="wrap duo" id="proyek">
        <div className="panel" style={{ flex: "1 1 560px", padding: 14, flexDirection: "row", flexWrap: "wrap", gap: 24 }}>
          <figure className="hexlong figure-fill" style={{ flex: "1 1 220px", margin: 0, minHeight: 260, background: "var(--beton)" }}>
            <img src="/img/galeri/galeri-13.webp" alt="Area parkir luas berpaving abu-abu pola tulang ikan dengan marka kuning" width={600} height={400} loading="lazy" />
          </figure>
          <div className="stack" style={{ flex: "1 1 280px", minWidth: 0, gap: 16, padding: "22px 22px 22px 0" }}>
            <h2>{s.project_title}</h2>
            <p className="muted card-summary">{s.project_text}</p>
            {tkdn.length > 0 && (
              <div className="tiles">
                {tkdn.map((p, i) => (
                  <div className="tile" key={p.id} style={{ background: TILE_COLORS[i % 3].bg }}>
                    <b style={{ color: TILE_COLORS[i % 3].fg }}>{p.tkdn}%</b>
                    <span>TKDN {p.name}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="spec-badges">
              <span className="spec-badge spec-badge-accent">SK Kemenperin RI</span>
              <span className="spec-badge">Berlaku s.d. 2031</span>
              <span className="spec-badge">Siap Dokumen Tender</span>
            </div>
            <a className="btn btn-ghost" style={{ alignSelf: "flex-start" }} href={waLink(s.whatsapp, "Halo Istana Block, saya minta penawaran material proyek dan salinan sertifikat TKDN.")} target="_blank" rel="noopener">
              Minta penawaran proyek
            </a>
          </div>
        </div>
        {jasa && (
          <div className="panel" style={{ flex: "1 1 380px" }}>
            <h2>{jasa.name}</h2>
            <div className="spec-badges">
              <span className="spec-badge">Min. 200 m²</span>
              <span className="spec-badge spec-badge-accent">Garansi 1 bulan</span>
            </div>
            <p className="muted small card-summary">{jasa.summary}</p>
            <div className="rowlist">
              {jasa.priceRows.map((r, i) => (
                <div className="rowitem" key={i}>
                  <div>
                    <b>{r.variant}</b>
                    <div className="small muted">{r.detail}</div>
                  </div>
                  <b className="tabular" style={{ whiteSpace: "nowrap", color: "var(--tinta)" }}>{r.price != null ? `${rupiah(r.price)}/${r.unit}` : "Hubungi admin"}</b>
                </div>
              ))}
            </div>
            <Link href={`/produk/${jasa.slug}`} style={{ fontWeight: 600 }}>Syarat & detail paket →</Link>
          </div>
        )}
      </section>

      <section className="wrap section" aria-labelledby="galeri-title" style={{ paddingTop: 32 }}>
        <div className="section-head">
          <h2 id="galeri-title">Hasil pemasangan</h2>
          <Link href="/galeri" style={{ fontWeight: 600 }}>Lihat {GALLERY.length} foto dokumentasi →</Link>
        </div>
        <GalleryGrid items={GALLERY.filter((g) => g.kategori === "Pemasangan paving").slice(0, 6)} teaser />
      </section>

      {reviews.length > 0 && (
        <section className="wrap section" id="ulasan" style={{ paddingTop: 32 }}>
          <div className="section-head">
            <h2>Kata pelanggan</h2>
            {s.maps_url && <a href={s.maps_url} target="_blank" rel="noopener" style={{ fontWeight: 600 }}>Baca {s.google_review_count} ulasan Google →</a>}
          </div>
          <div className="reviews">
            {reviews.slice(0, 6).map((r) => (
              <figure className="review" key={r.id}>
                <div className="stars" role="img" aria-label={`${r.rating} dari 5 bintang`}>{"★".repeat(r.rating)}</div>
                <blockquote>{r.quote}</blockquote>
                <figcaption className="small muted">{r.name}{r.context ? ` · ${r.context}` : ""}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {faq.length > 0 && (
        <section className="wrap section" aria-labelledby="faq-title" style={{ paddingTop: 32 }}>
          <div className="section-head">
            <h2 id="faq-title">Pertanyaan yang sering diajukan</h2>
            <Link href="/kontak" style={{ fontWeight: 600 }}>Tanya langsung →</Link>
          </div>
          <FaqList items={faq} />
        </section>
      )}

      {articles.length > 0 && (
        <section className="wrap section" style={{ paddingTop: 32 }}>
          <div className="section-head">
            <h2>Panduan &amp; artikel</h2>
            <Link href="/artikel" style={{ fontWeight: 600 }}>Semua artikel →</Link>
          </div>
          <div className="grid-cards artikel-grid">
            {articles.map((a) => (
              <ArticleCard
                key={a.id}
                headingLevel="h3"
                item={{
                  id: a.id,
                  slug: a.slug,
                  title: a.title,
                  category: a.category,
                  excerpt: a.excerpt,
                  coverSrc: imageUrl(a.coverKey),
                  coverMeta: a.coverMeta,
                  publishedDate: tanggal(a.publishedAt),
                  publishedMs: a.publishedAt ? a.publishedAt.getTime() : 0,
                  readMinutes: a.readMinutes,
                }}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
