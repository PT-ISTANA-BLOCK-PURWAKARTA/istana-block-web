import type { NavItem } from "./PanelNav";

const matches = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/**
 * Menu yang sedang aktif = tautan terpanjang yang cocok (mis. /stok/penyesuaian mengalahkan /stok), termasuk alamat "also".
 * Item pertama dianggap beranda: aktif hanya bila alamatnya sama persis.
 */
export function activeItem<T extends NavItem>(items: T[], path: string): T | undefined {
  const root = items[0]?.href;
  return items
    .flatMap((i) => [i.href, ...(i.also ?? [])].map((h) => ({ i, h })))
    .filter(({ h, i }) => (i.href === root && h === root ? path === root : matches(path, h)))
    .sort((a, b) => b.h.length - a.h.length)[0]?.i;
}
