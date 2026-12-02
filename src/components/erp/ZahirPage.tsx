// Kerangka halaman daftar/laporan seragam Istana Block (selaras dengan PageHead di Situs & Operasional):
// tautan kembali ke menu hub, kepala halaman bersih di atas kanvas --latar, isi, dan footer opsional.
import Link from "next/link";

export function ZahirPage({
  title,
  sub,
  hub,
  actions,
  foot,
  children,
}: {
  title: string;
  sub?: React.ReactNode;
  /** Menu bagiannya: tujuan Kembali agar pengguna tidak pernah terjebak di riwayat filter. */
  hub: string;
  actions?: React.ReactNode;
  foot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="zpg">
      <div className="zpg-head">
        <Link href={hub} className="back-link" title="Kembali ke menu utama bagian ini">
          ← Kembali ke menu
        </Link>
        <div className="admin-head">
          <div>
            <h1>{title}</h1>
            {sub && <p className="muted" style={{ marginTop: 4 }}>{sub}</p>}
          </div>
          {actions && <div className="head-actions">{actions}</div>}
        </div>
      </div>
      <div className="zpg-body">{children}</div>
      {foot && <div className="zd-foot">{foot}</div>}
    </div>
  );
}
