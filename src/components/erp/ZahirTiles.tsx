// Kisi bento arsitektural khas Istana Block: kartu putih langsung di atas beton (--latar),
// pola penguncian 6 kolom tanpa celah gantung (seperti keping paving), 1 jangkar Biru Tua bermotif hex,
// 1 kartu aksen Oranye solid, serta lencana & panah segi enam khas Istana Block.
import Link from "next/link";
import { Icon } from "@/components/panel/Icon";
import type { Tile } from "@/lib/erp/zahirMenu";

/** Hitung lebar kolom pada kisi 6 kolom agar setiap baris rapat penuh tanpa lubang sisa. */
function tileSpan(index: number, total: number): 2 | 3 | 6 {
  if (total <= 1) return 6;
  if (total === 2) return 3;
  const rem = total % 3;
  if (rem === 0) return 2;
  if (rem === 2) return index >= total - 2 ? 3 : 2;
  // rem === 1 (mis. 4, 7, 10): baris awal (2 kartu) dan baris akhir (2 kartu) masing-masing span 3.
  return index < 2 || index >= total - 2 ? 3 : 2;
}

export function ZahirTiles({ tiles }: { tiles: Tile[] }) {
  // Promosikan maksimal 1 kartu jangkar (Navy hexpat) & 1 kartu aksi utama (Oranye hex solid)
  // ke sudut kiri-atas baris pertama agar komposisi bento selalu seimbang dan mudah dipindai.
  const featuredIndices = tiles
    .map((t, i) => (t.href && (t.w === 2 || t.h === 2) ? i : -1))
    .filter((i) => i >= 0);
  const anchorOrig = featuredIndices[0] ?? tiles.findIndex((t) => Boolean(t.href));
  const primaryOrig = featuredIndices[1] ?? -1;

  const ordered: { tile: Tile; role: "anchor" | "featured" | "normal" }[] = [];
  if (anchorOrig >= 0) ordered.push({ tile: tiles[anchorOrig], role: "anchor" });
  if (primaryOrig >= 0) ordered.push({ tile: tiles[primaryOrig], role: "featured" });
  tiles.forEach((tile, i) => {
    if (i !== anchorOrig && i !== primaryOrig) ordered.push({ tile, role: "normal" });
  });

  return (
    <div className="zt-grid">
      {ordered.map(({ tile: t, role }, idx) => {
        const isAnchor = role === "anchor" && Boolean(t.href);
        const isFeatured = role === "featured" && Boolean(t.href);
        const span = tileSpan(idx, ordered.length);
        const cls = [
          "zt",
          `zt-span-${span}`,
          isAnchor ? "is-anchor hexpat" : "",
          isFeatured ? "is-featured" : "",
          !t.href ? "is-locked" : "",
        ]
          .filter(Boolean)
          .join(" ");

        const body = (
          <>
            <span className="zt-icon" aria-hidden="true">
              <Icon name={t.href ? t.icon : "lock"} size={21} stroke={1.85} />
            </span>
            <span className="zt-text">
              {isAnchor && <span className="zt-eyebrow">Menu utama</span>}
              {isFeatured && <span className="zt-eyebrow">Aksi utama</span>}
              <span className="zt-label">{t.label}</span>
              {!t.href && <span className="zt-soon">{t.note ?? "Segera"}</span>}
            </span>
            {t.href && (
              <span className={isAnchor || isFeatured ? "zt-go is-hex" : "zt-go"} aria-hidden="true">
                <Icon name="chevron" size={16} />
              </span>
            )}
          </>
        );
        return t.href ? (
          <Link key={t.label} href={t.href} className={cls}>
            {body}
          </Link>
        ) : (
          <span key={t.label} className={cls} aria-disabled="true" title="Belum tersedia di web">
            {body}
          </span>
        );
      })}
    </div>
  );
}
