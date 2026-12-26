// Halaman cetak (PrintDoc, .print-page) → berkas PDF A4 di peramban, untuk dilampirkan ke email.
// html2canvas & jsPDF dimuat dari aset statis /vendor saat dipakai saja, supaya tidak ikut bundel Worker.
type Canvas2 = (el: HTMLElement, o: Record<string, unknown>) => Promise<HTMLCanvasElement>;
type Pdf = { addPage(): void; addImage(d: string, t: string, x: number, y: number, w: number, h: number): void; output(t: "blob"): Blob };
type Libs = { html2canvas: Canvas2; jspdf: { jsPDF: new (o: Record<string, unknown>) => Pdf } };

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.onload = () => resolve();
    el.onerror = () => { el.remove(); reject(new Error(`Gagal memuat ${src}`)); };
    document.head.appendChild(el);
  });
}

export async function printPageToPdf(url: string, fileName: string): Promise<File> {
  const w = window as unknown as Partial<Libs>;
  if (!w.html2canvas) await loadScript("/vendor/html2canvas-1.4.1.min.js");
  if (!w.jspdf) await loadScript("/vendor/jspdf-2.5.2.umd.min.js");
  const { html2canvas, jspdf } = window as unknown as Libs;
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:900px;height:1300px;border:0";
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Halaman surat terlalu lama dimuat")), 45_000);
      frame.onload = () => { clearTimeout(timer); resolve(); };
      frame.src = url;
      document.body.appendChild(frame);
    });
    const doc = frame.contentDocument;
    const page = doc?.querySelector<HTMLElement>(".print-page");
    if (!doc || !page) throw new Error("Halaman surat tidak terbuka");
    await Promise.all([...doc.images].map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))));
    await doc.fonts.ready;
    // Huruf web digambar html2canvas dengan spasi rapat: PDF memakai Arial.
    const css = doc.createElement("style");
    css.textContent = ".print-page, .print-page * { font-family: Arial, Helvetica, sans-serif !important; letter-spacing: normal !important; }";
    doc.head.appendChild(css);
    page.style.boxShadow = "none";
    page.style.width = "210mm";
    page.style.minHeight = "296mm";
    const shot = await html2canvas(page, { scale: 2, backgroundColor: "#ffffff", windowWidth: 900, logging: false });
    const pdf = new jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    const full = Math.floor((shot.width * 297) / 210);
    if (shot.height <= full * 1.35) {
      // Lewat sedikit dari satu halaman: diperkecil supaya tetap satu lembar.
      const fit = Math.min(1, full / shot.height), width = 210 * fit;
      pdf.addImage(shot.toDataURL("image/jpeg", 0.92), "JPEG", (210 - width) / 2, 0, width, (shot.height * width) / shot.width);
    } else {
      // Surat panjang: dipotong di batas baris tabel / paragraf, bukan di tengah tulisan. Halaman lanjutan diberi jarak atas.
      const box = page.getBoundingClientRect(), ratio = shot.width / box.width, gap = Math.round((shot.width * 12) / 210);
      const cuts = [...page.querySelectorAll<HTMLElement>("tr, :scope > *:not(table)")].map((el) => Math.ceil((el.getBoundingClientRect().bottom - box.top) * ratio) + 1).sort((x, y) => x - y);
      for (let top = 0, n = 0; top < shot.height - 8; n++) {
        const room = full - (n ? gap : 0) - gap;
        const end = shot.height - top <= room + gap ? shot.height : cuts.filter((c) => c > top + room / 2 && c <= top + room).pop() ?? top + room;
        const part = doc.createElement("canvas");
        part.width = shot.width;
        part.height = end - top;
        part.getContext("2d")!.drawImage(shot, 0, top, shot.width, part.height, 0, 0, shot.width, part.height);
        if (n) pdf.addPage();
        pdf.addImage(part.toDataURL("image/jpeg", 0.92), "JPEG", 0, n ? 12 : 0, 210, (part.height * 210) / shot.width);
        top = end;
      }
    }
    return new File([pdf.output("blob")], fileName, { type: "application/pdf" });
  } finally { frame.remove(); }
}
