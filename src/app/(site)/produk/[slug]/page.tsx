import { INAPROC_URL } from "@/lib/inaproc";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogPreviewButton } from "@/components/CatalogModalTrigger";
import { Hex } from "@/components/Hex";
import { JsonLd } from "@/components/JsonLd";
import { Markdown } from "@/components/Markdown";
import { ProductCard } from "@/components/ProductCard";
import { SpecSheetGrid } from "@/components/SpecSheetGrid";
import { fotoLebar, logoTercetak, responsif } from "@/lib/img";
import specSheets from "@/data/spec-sheets.json";
import { getEnv } from "@/db";
import type { PriceRow, Product } from "@/db/schema";
import { imageUrl, ongkirNote, priceLabel, rupiah, tanggal, telLink, waLink } from "@/lib/format";
import { productOffers } from "@/lib/jsonld";
import { getProductBySlug, listProducts } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { uditchSizes } from "@/lib/uditch";
import { UditchPicker } from "@/components/UditchPicker";
import { PavingPicker } from "@/components/PavingPicker";
import { pavingTypes } from "@/lib/pavingPilih";
import { clampDescription, clampTitle, fitTitle } from "@/lib/title";

const CATALOG_PAGE_BY_PRODUCT: Record<string, number> = {
  "paving-block": 3,
  "jasa-pasang-paving": 4,
  kanstin: 5,
  "buis-beton": 6,
  "greffel-beton": 7,
  "u-ditch": 9,
  "genteng-beton": 10,
};

type Props = { params: Promise<{ slug: string }> };

/** Menyeragamkan label tampil "Gravel (Greffel)" untuk greffel-beton sebelum/sesudah migrasi D1 tanpa menyentuh slug/gambar atau membungkus ulang. */
function formatGravelText(text: string): string {
  return text.replace(
    /(gravel\s*\(\s*gr[ae]ff?(?:el|le)\s*\))|(?<![/-])\b(gr[ae]ff?(?:el|le))\b(?!-)/gi,
    (full, wrapped: string | undefined, word: string | undefined) => {
      if (wrapped) return full;
      if (!word) return full;
      return word[0] === word[0].toUpperCase() ? "Gravel (Greffel)" : "gravel (greffel)";
    },
  );
}

function normalizeProductDisplay(p: Product): Product {
  if (p.slug !== "greffel-beton") return p;
  return {
    ...p,
    name: formatGravelText(p.name),
    summary: formatGravelText(p.summary),
    description: formatGravelText(p.description),
    seoTitle: p.seoTitle ? formatGravelText(p.seoTitle) : p.seoTitle,
    seoDescription: p.seoDescription ? formatGravelText(p.seoDescription) : p.seoDescription,
    waText: p.waText ? formatGravelText(p.waText) : p.waText,
    specs: p.specs.map((x) => ({ label: formatGravelText(x.label), value: formatGravelText(x.value) })),
    priceRows: p.priceRows.map((r) => ({
      ...r,
      group: formatGravelText(r.group),
      variant: formatGravelText(r.variant),
      detail: formatGravelText(r.detail),
    })),
    faq: p.faq.map((f) => ({ q: formatGravelText(f.q), a: formatGravelText(f.a) })),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const raw = await getProductBySlug((await params).slug);
  if (!raw) return { title: "Produk tidak ditemukan", robots: { index: false } };
  const p = normalizeProductDisplay(raw);
  const fallbackTitle = `Harga ${p.name} Purwakarta`;
  const title = clampTitle(p.seoTitle || fallbackTitle);
  const price = priceLabel(p);
  let summary = p.summary;
  const room = 155 - price.length - 2;
  if (summary.length > room) summary = summary.slice(0, room).replace(/[\s,.;:]+\S*$/, "") + "…";
  const description = clampDescription(p.seoDescription || `${summary} ${price}.`);
  const img = imageUrl(p.imageKey);
  return {
    // seoTitle dari panel sudah lengkap dengan merek; "absolute" mencegah template layout menempelkan akhiran merek kedua.
    title: p.seoTitle ? { absolute: clampTitle(p.seoTitle) } : fitTitle(fallbackTitle),
    description,
    alternates: { canonical: `/produk/${p.slug}` },
    openGraph: {
      title,
      description,
      url: `/produk/${p.slug}`,
      images: img
        ? [img]
        : [
            { url: "/og-default.webp", width: 1200, height: 630, type: "image/webp" },
            { url: "/og-default.jpg", width: 1200, height: 630, type: "image/jpeg" },
          ],
    },
  };
}

const STEPS = [
  { t: "Kirim kebutuhan", d: "Ukuran, jumlah, gambar kerja atau BoQ bila ada, dan titik lokasi." },
  { t: "Terima penawaran", d: "Harga, ongkir, dan jadwal kirim dalam satu dokumen tertulis." },
  { t: "DP saat PO", d: "Pelunasan saat barang tiba di lokasi, sesuai kesepakatan." },
  { t: "Dikirim armada pabrik", d: "Truk crane dan flatbed langsung dari pabrik Purwakarta." },
];

function groupRows(rows: PriceRow[]) {
  const map = new Map<string, PriceRow[]>();
  for (const r of rows) {
    const g = r.group || "Daftar harga";
    map.set(g, [...(map.get(g) ?? []), r]);
  }
  return [...map.entries()];
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [raw, s, env, all] = await Promise.all([getProductBySlug(slug), getSettings(), getEnv(), listProducts()]);
  if (!raw) notFound();
  const p = normalizeProductDisplay(raw);
  const img = imageUrl(p.imageKey);
  const groups = groupRows(p.priceRows);
  // U-Ditch: pilihan ukuran + harga + WhatsApp di bagian atas (keputusan pemilik 30/12/2026).
  const sizes = p.slug === "u-ditch" ? uditchSizes(p.priceRows) : [];
  // Tanpa harga satu pun, pemilih paving tidak ditampilkan (halaman tetap seperti biasa).
  const paving = p.slug === "paving-block" ? pavingTypes(p.priceRows).filter((_, __, all) => all.some((t) => t.thick.some((x) => x.price != null))) : [];
  const picker = sizes.length > 0 || paving.length > 0;
  const hasDetail = p.priceRows.some((r) => r.detail);
  const related = all.filter((x) => x.id !== p.id && x.category !== "Jasa").slice(0, 3).map(normalizeProductDisplay);
  // Offer di JSON-LD hanya dari angka yang tampil di halaman (hero dan tabel); tanpa angka → tanpa offers.
  const offers = productOffers(p, env.SITE_URL);
  const url = `${env.SITE_URL}/produk/${p.slug}`;
  const waText = p.waText?.trim() || `Halo Istana Block, saya mau tanya harga ${p.name}. Ukuran: ..., jumlah: ..., lokasi kirim: ...`;
  // H1 memuat lokasi. Jasa dibiarkan (H1-nya diatur lewat panel), begitu pula nama yang sudah menyebut Purwakarta.
  const h1 = p.category === "Jasa" || /purwakarta/i.test(p.name) ? p.name : `${p.name} Purwakarta`;
  // Semua baris tanpa harga: tampilkan tabel tanpa kolom harga plus satu blok ajakan, bukan deretan "Hubungi".
  const noPrices = p.priceRows.length > 0 && p.priceRows.every((r) => r.price == null);
  // CTA sekunder: kalkulator hanya untuk paving. Tautan biasa (server-rendered), bukan widget, jadi terbaca crawler tanpa JS.
  const calcLink = p.category === "Paving" ? <a className="btn btn-ghost" href="/pola-paving">Hitung kebutuhan paving</a> : null;
  const catalogLink = (
    <CatalogPreviewButton
      whatsapp={s.whatsapp}
      initialPage={CATALOG_PAGE_BY_PRODUCT[p.slug] ?? 1}
      label="Lihat katalog (PDF)"
    />
  );

  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": p.category === "Jasa" ? "Service" : "Product",
            name: p.name,
            description: p.summary,
            url,
            ...(img ? { image: img.startsWith("http") ? img : `${env.SITE_URL}${img}` } : {}),
            brand: { "@type": "Brand", name: "Istana Block" },
            ...(offers ? { offers } : {}),
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Beranda", item: env.SITE_URL },
              { "@type": "ListItem", position: 2, name: "Produk", item: `${env.SITE_URL}/produk` },
              { "@type": "ListItem", position: 3, name: p.name, item: url },
            ],
          },
          ...(p.faq.length
            ? [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: p.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }]
            : []),
        ]}
      />
      <div className="wrap">
        <nav aria-label="Lokasi halaman" className="breadcrumb">
          <ol><li><Link href="/">Beranda</Link></li><li><Link href="/produk">Produk</Link></li><li>{p.name}</li></ol>
        </nav>
        <section className="product-hero">
          <div className="hero-text" style={{ gap: 22 }}>
            <h1>{h1}</h1>
            <p className="hero-lead" style={{ fontSize: 18 }}>{p.summary}</p>
            {sizes.length > 0 && <UditchPicker sizes={sizes} whatsapp={s.whatsapp} />}
            {paving.length > 0 && <PavingPicker types={paving} whatsapp={s.whatsapp} pickup={p.priceFrom} />}
            {!picker && p.priceFrom != null && (
              <p className="tabular" style={{ fontSize: 18, margin: 0 }}>
                <b style={{ color: "var(--biru-tua)" }}>{priceLabel(p)}</b> <span className="muted">· {ongkirNote(p)}</span>
              </p>
            )}
            {(p.specs.length > 0 || p.tkdn) && (
              <dl className="specs">
                {p.specs.map((x, i) => (
                  <div key={i}><dt>{x.label}</dt><dd>{x.value}</dd></div>
                ))}
                {p.tkdn && <div className="accent"><dt>TKDN Kemenperin</dt><dd>{p.tkdn}%</dd></div>}
              </dl>
            )}
            <div className="actions">
              {!picker && <a className="btn btn-primary" href={waLink(s.whatsapp, waText)} target="_blank" rel="noopener">Minta harga + ongkir</a>}
              {p.priceRows.length > 0 && <a className="btn btn-ghost" href="#harga">{noPrices ? "Lihat ukuran" : "Lihat tabel harga"}</a>}
              {calcLink}
              {catalogLink}
            </div>
          </div>
          <div className="product-art">
            <div className="hex" aria-hidden="true" style={{ position: "absolute", right: 4, top: 0, width: 210, height: 242, background: "var(--biru-muda)", transform: "rotate(7deg)" }} />
            <Hex size={84} color="#FE5722" className="deco" style={{ right: 18, bottom: 6, transform: "rotate(-6deg)" }} />
            <Hex size={48} color="#B5B4AF" className="deco" style={{ left: 8, bottom: 40, transform: "rotate(9deg)" }} />
            <figure className={`hex ${img ? "" : "hexpat-light"} ${fotoLebar(img) ? "hex-utuh" : ""}`} style={{ position: "relative" }}>
              {/* Gambar hero = LCP: prioritas tinggi dan tidak lazy. */}
              {img ? (
                <>
                  <img src={img} {...responsif(img, "(max-width: 720px) 254px, 404px")} alt={`Foto ${p.name}`} width={1600} height={1200} fetchPriority="high" loading="eager" decoding="async" />
                  {!logoTercetak(img) && <span className="card-watermark product-hero-watermark" aria-hidden="true">
                    <img src="/brand/logo-istana-block-300.webp" alt="" width={300} height={90} loading="lazy" decoding="async" />
                  </span>}
                </>
              ) : <figcaption>Foto {p.name.toLowerCase()} menyusul</figcaption>}
            </figure>
          </div>
        </section>

        {p.priceRows.length > 0 && (
          <section id="harga" style={{ paddingBottom: 56 }}>
            <div className="section-head">
              <h2>{noPrices ? `Ukuran dan harga ${p.name}` : `Daftar harga ${p.name}`}</h2>
              <p className="muted small">
                {noPrices ? (
                  "Ukuran dan jenis yang tersedia. Harga dikonfirmasi lewat penawaran tertulis, belum termasuk ongkir."
                ) : (
                  <>
                    {paving.length ? <>Harga per jenis gratis ongkir{p.priceFrom != null && <>; ambil sendiri di pabrik {priceLabel(p)}</>}.</> : ongkirNote(p) === "gratis ongkir" ? "Gratis ongkir." : "Belum termasuk ongkir."} Harga dapat berubah; penawaran tertulis yang berlaku.
                    <span style={{ display: "block" }}>
                      Harga diperbarui <time dateTime={p.updatedAt.toISOString()}>{tanggal(p.updatedAt)}</time>
                    </span>
                  </>
                )}
              </p>
            </div>
            <div className="tables">
              {groups.map(([g, rows]) => (
                <div className="table-card" key={g}>
                  <table>
                    <caption>{g}</caption>
                    <thead>
                      <tr>
                        <th scope="col">Ukuran / jenis</th>
                        {hasDetail && <th scope="col" className="col-detail">Keterangan</th>}
                        {!noPrices && <th scope="col" className="num">Harga</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr key={i}>
                          <td className="variant">
                            {r.variant}
                            {r.detail && <div className="detail-inline small muted">{r.detail}</div>}
                          </td>
                          {hasDetail && <td className="muted col-detail">{r.detail}</td>}
                          {!noPrices && <td className="num"><b>{r.price != null ? rupiah(r.price) : "Hubungi"}</b>{r.unit ? <span className="muted small">/{r.unit}</span> : null}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
            {/* Titik keputusan: tombol tepat di bawah tabel berangka. Kalau tanpa harga, blok ajakan di bawah sudah menjadi CTA-nya. */}
            {!noPrices && (
              <div className="actions" style={{ marginTop: 20, alignItems: "center" }}>
                <a className="btn btn-primary" href={waLink(s.whatsapp, waText)} target="_blank" rel="noopener">Minta harga + ongkir</a>
                {calcLink}
                <span className="muted small">Kirim ukuran dan lokasi; admin membalas dengan penawaran tertulis berisi harga dan ongkir.</span>
              </div>
            )}
            {noPrices && (
              <div className="panel" style={{ marginTop: 20 }}>
                <h3 style={{ fontSize: 24 }}>Harga mengikuti ukuran, warna, dan volume pesanan</h3>
                <p className="muted">
                  {p.priceFrom != null && <>Harga acuan {priceLabel(p)}, {ongkirNote(p)}. </>}
                  Kirim kebutuhan Anda lewat WhatsApp; admin membalas dengan penawaran tertulis berisi harga dan ongkir ke lokasi Anda.
                </p>
                <p className="muted small">
                  Harga diperbarui <time dateTime={p.updatedAt.toISOString()}>{tanggal(p.updatedAt)}</time>
                </p>
                <div className="actions">
                  <a className="btn btn-primary" href={waLink(s.whatsapp, waText)} target="_blank" rel="noopener">Minta harga + ongkir</a>
                  {calcLink}
                </div>
              </div>
            )}
          </section>
        )}

        {(() => {
          const sheets = (specSheets as Record<string, { src: string; title: string; alt: string; w: number; h: number }[]>)[p.slug];
          if (!sheets?.length) return null;
          return (
            <section aria-labelledby="lembar" style={{ paddingBottom: 56 }}>
              <div className="section-head" style={{ marginBottom: 18 }}>
                <h2 id="lembar">Lembar spesifikasi &amp; TKDN</h2>
                <p className="muted small">Klik untuk melihat ukuran penuh.</p>
              </div>
              <SpecSheetGrid items={sheets} />
            </section>
          );
        })()}

        {p.description && (
          <section style={{ paddingBottom: 56 }}>
            <Markdown>{p.description}</Markdown>
          </section>
        )}

        <section style={{ paddingBottom: 56 }}>
          <h2 style={{ fontSize: 34, marginBottom: 22 }}>Cara memesan</h2>
          <ol className="steps" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {STEPS.map((x, i) => (
              <li className="step" key={x.t}>
                <span className="step-n hex" aria-hidden="true">{i + 1}</span>
                <b style={{ fontSize: 18, color: "var(--biru-tua)" }}>{x.t}</b>
                <span className="muted">{x.d}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="duo" style={{ paddingTop: 0 }}>
          {p.faq.length > 0 && (
            <div className="stack faq" style={{ flex: "1 1 520px", minWidth: 0, gap: 12 }}>
              <h2 style={{ fontSize: 34, marginBottom: 8 }}>Pertanyaan umum</h2>
              {p.faq.map((f, i) => (
                <details key={i}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          )}
          <aside className="cta-aside hexpat" style={{ flex: "1 1 320px", minWidth: 0 }}>
            <h2>Kirim kebutuhan Anda</h2>
            <p>Ukuran, jumlah, dan lokasi proyek. Admin mengirim penawaran berisi harga, ongkir, dan jadwal.</p>
            <a className="btn btn-primary" href={waLink(s.whatsapp, waText)} target="_blank" rel="noopener">WhatsApp {s.whatsapp}</a>
            <a href={telLink(s.phone)}>atau telepon {s.phone}</a>
          </aside>
        </section>

        {related.length > 0 && (
          <section className="section" style={{ paddingTop: 24 }}>
            <h2 style={{ fontSize: 28, marginBottom: 20 }}>Produk lain</h2>
            <div className="grid-cards">
              {related.map((x) => (
                <ProductCard key={x.id} p={x} />
              ))}
            </div>
            <div className="chips" style={{ marginTop: 22 }} aria-label="Referensi teknis dan sampel terkait">
              <Link className="chip-link" href="/sampel">Cek sampel &amp; hitung cepat</Link>
              <Link className="chip-link" href={`/katalog?halaman=${CATALOG_PAGE_BY_PRODUCT[p.slug] ?? 1}`}>Buka halaman {p.name} di Katalog</Link>
              <Link className="chip-link" href="/sertifikat-tkdn">Sertifikat TKDN Kemenperin</Link>
              <a className="chip-link" href={INAPROC_URL} target="_blank" rel="noopener">Beli lewat INAPROC (instansi)</a>
              {p.slug === "paving-block" && (
                <>
                  <Link className="chip-link" href="/solusi-paving-block-industri-tahan-beban-berat-perawatan-hemat">Solusi paving kawasan industri</Link>
                  <Link className="chip-link" href="/pasang-paving-istanablock">Profil produksi &amp; pemasangan</Link>
                </>
              )}
              {p.slug === "jasa-pasang-paving" && (
                <>
                  <Link className="chip-link" href="/servis">Layanan pemasangan &amp; servis</Link>
                  <Link className="chip-link" href="/pasang-paving-istanablock">Standar pemasangan pabrik</Link>
                </>
              )}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
