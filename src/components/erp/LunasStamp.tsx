// Cap LUNAS bulat tinta merah (desain disetujui pemilik 30/11/2026): busur atas nama perusahaan, logo di tengah (satu warna
// tinta), pita LUNAS, tanggal dilunasi, busur bawah "★ PURWAKARTA ★". IB (juga U-Ditch IN-UD) dan IBN; angkutan tetap cap kotak.
const INK = "#c62828";
const STAMPS = {
  // Tanda logo saja (file terpisah, tanpa tulisan) supaya utuh dan tidak ada huruf yang ikut terpotong.
  ib: { company: "PT. ISTANA BLOCK PURWAKARTA", logo: "/brand/logo-ib-mark.png", x: 80, y: 48, w: 40, h: 46 },
  ibn: { company: "CV ISTANA BANGUN NUSANTARA", logo: "/brand/logo-ibn-mark.png", x: 60, y: 46, w: 80, h: 47 },
} as const;

export type StampKind = keyof typeof STAMPS;
export const stampKindOf = (issuer: string): StampKind | null => (issuer === "ib" || issuer === "ud" ? "ib" : issuer === "ibn" ? "ibn" : null);

export function LunasStamp({ kind, date, uid, size = 150 }: { kind: StampKind; /** dd/mm/yyyy */ date: string | null; uid: string; size?: number }) {
  const s = STAMPS[kind];
  const id = `ls-${uid}`;
  return (
    <svg className="lunas-stamp" width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={`Cap LUNAS ${s.company}${date ? ` ${date}` : ""}`}>
      <defs>
        {/* Logo jadi satu warna tinta: bagian gelap → merah pekat, putih → tembus. */}
        <filter id={`${id}-ink`} colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values="0 0 0 0 0.776  0 0 0 0 0.157  0 0 0 0 0.157  -0.66 -1.3 -0.24 2.2 0" />
        </filter>
        <path id={`${id}-top`} d="M 36.8 136.5 A 73 73 0 1 1 163.2 136.5" />
        <path id={`${id}-bot`} d="M 44 138 A 68 68 0 0 0 156 138" />
      </defs>
      <g fill="none" stroke={INK}>
        <circle cx="100" cy="100" r="95" strokeWidth="4" />
        <circle cx="100" cy="100" r="88" strokeWidth="1.4" />
        <circle cx="100" cy="100" r="56" strokeWidth="1.4" />
      </g>
      <text fontFamily="Poppins, Arial, sans-serif" fontWeight={800} fontSize="10.2" letterSpacing="0.7" fill={INK}>
        <textPath href={`#${id}-top`} startOffset="50%" textAnchor="middle">{s.company}</textPath>
      </text>
      <text fontFamily="Poppins, Arial, sans-serif" fontWeight={700} fontSize="9.6" letterSpacing="1.6" fill={INK} dominantBaseline="hanging">
        <textPath href={`#${id}-bot`} startOffset="50%" textAnchor="middle">★ PURWAKARTA ★</textPath>
      </text>
      <image href={s.logo} x={s.x} y={s.y} width={s.w} height={s.h} preserveAspectRatio="xMidYMid meet" filter={`url(#${id}-ink)`} />
      <rect x="24" y="96" width="152" height="30" rx="3" fill="#fff" stroke={INK} strokeWidth="3" />
      <text x="100" y="119" textAnchor="middle" fontFamily="Poppins, 'Arial Black', sans-serif" fontWeight={900} fontSize="25" letterSpacing="6" fill={INK}>LUNAS</text>
      {date && <text x="100" y="142" textAnchor="middle" fontFamily="Poppins, Arial, sans-serif" fontWeight={700} fontSize="11.5" letterSpacing="1" fill={INK}>Tgl. {date}</text>}
    </svg>
  );
}
