"use client";

// Tombol "← Kembali": pulang ke halaman sebelumnya bila benar-benar halaman lain (bukan sekadar ganti filter/tab di
// halaman yang sama atau halaman login). Bila sama / dibuka langsung di tab baru → langsung ke `fallback`.
import { useRouter } from "next/navigation";
import { Icon } from "@/components/panel/Icon";

type NavLike = { currentEntry: { index: number } | null; entries(): { url: string | null }[] };

export function BackButton({
  fallback,
  label = "Kembali",
  className = "btn btn-ghost btn-sm zd-back",
}: {
  fallback: string;
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const kembali = () => {
    const nav = (window as unknown as { navigation?: NavLike }).navigation;
    const prev = nav?.currentEntry ? nav.entries()[nav.currentEntry.index - 1] : undefined;
    if (nav) {
      if (prev?.url) {
        const prevUrl = new URL(prev.url);
        const samePage = prevUrl.pathname === window.location.pathname;
        const isLogin = prevUrl.pathname.endsWith("/masuk");
        if (!samePage && !isLogin) {
          router.back();
          return;
        }
      }
      router.push(fallback);
      return;
    }
    router.push(fallback);
  };
  return (
    <button
      type="button"
      className={className}
      onClick={kembali}
      title="Kembali ke menu sebelumnya"
      aria-label="Kembali ke menu sebelumnya"
    >
      <Icon name="back" size={16} /> <span className="zd-back-txt">{label}</span>
    </button>
  );
}
