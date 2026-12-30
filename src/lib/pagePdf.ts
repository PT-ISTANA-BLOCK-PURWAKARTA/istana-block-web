// Halaman cetak (PrintDoc, .print-page) → berkas PDF A4 di peramban, untuk dilampirkan ke email.
// html2canvas & jsPDF dimuat dari aset statis /vendor saat dipakai saja, supaya tidak ikut bundel Worker.
type Canvas2 = (el: HTMLElement, o: Record<string, unknown>) => Promise<HTMLCanvasElement>;
type Pdf = { addPage(format?: string, orientation?: string): void; addImage(d: string, t: string, x: number, y: number, w: number, h: number): void; output(t: "blob"): Blob };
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

export async function loadPdfLibs(): Promise<Libs> {
  const w = window as unknown as Partial<Libs>;
  if (!w.html2canvas) await loadScript("/vendor/html2canvas-1.4.1.min.js");
  if (!w.jspdf) await loadScript("/vendor/jspdf-2.5.2.umd.min.js");
  // html2canvas mengukur garis dasar huruf memakai <img> di halaman ini; aturan img{display:block} situs membuat teks PDF turun.
  if (!document.getElementById("h2c-img")) document.head.appendChild(Object.assign(document.createElement("style"), { id: "h2c-img", textContent: "body > div > img[src^=\"data:\"] { display: inline !important; }" }));
  return window as unknown as Libs;
}

export type Paper = { w: number; h: number };
/** Lembar kertas di halaman cetak. */
export const SHEETS = ".print-page, .ps-sheet, .rk-sheet, .sand-label";
/** Ukuran kertas (mm) dari aturan @page di halaman cetak; bawaan A4 tegak. */
export function paperOf(doc: Document): Paper {
  const rule = [...doc.querySelectorAll(".print-wrap style, :has(> .print-wrap) > style, body style")].map((s) => s.textContent?.match(/size:\s*(A4|A5)\s*(landscape)?/i)).filter(Boolean).pop();
  const [w, h] = rule?.[1].toUpperCase() === "A5" ? [148, 210] : [210, 297];
  return rule?.[2] ? { w: h, h: w } : { w, h };
}

const dataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
/** html2canvas tidak menggambar SVG berlogo (cap LUNAS): selama dipotret diganti gambar PNG yang sama. Hasil = fungsi untuk mengembalikannya. */
async function flattenSvg(root: HTMLElement): Promise<() => void> {
  const undo: (() => void)[] = [];
  for (const svg of root.querySelectorAll<SVGSVGElement>("svg")) {
    const { width, height } = svg.getBoundingClientRect();
    if (!width) continue;
    // Ukuran asli (sebelum diputar / diperkecil CSS) dari atribut width & height.
    const w = Number(svg.getAttribute("width")) || width, h = Number(svg.getAttribute("height")) || height;
    const copy = svg.cloneNode(true) as SVGSVGElement;
    for (const image of copy.querySelectorAll("image")) {
      const href = image.getAttribute("href") ?? image.getAttribute("xlink:href");
      if (href && !href.startsWith("data:")) image.setAttribute("href", await dataUrl(await (await fetch(new URL(href, window.location.origin))).blob()));
    }
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.removeAttribute("class");
    copy.setAttribute("width", String(w * 4));
    copy.setAttribute("height", String(h * 4));
    const picture = new Image();
    picture.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = w * 4;
    canvas.height = h * 4;
    canvas.getContext("2d")!.drawImage(picture, 0, 0);
    const img = root.ownerDocument.createElement("img");
    img.src = canvas.toDataURL("image/png");
    img.className = svg.getAttribute("class") ?? "";
    img.width = w;
    img.height = h;
    await img.decode();
    svg.replaceWith(img as unknown as string);
    undo.push(() => img.replaceWith(svg as unknown as string));
  }
  return () => undo.forEach((fn) => fn());
}

/** Logo samar lembar ini (dari CSS ::before) + ukurannya di layar. */
async function watermarkOf(page: HTMLElement): Promise<{ img: HTMLImageElement; w: number; h: number; opacity: number } | null> {
  const cs = page.ownerDocument.defaultView!.getComputedStyle(page, "::before"), url = cs.backgroundImage.match(/url\("?([^")]+)/)?.[1];
  if (!url || cs.display === "none") return null;
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { return null; }
  const [sw, sh] = cs.backgroundSize.split(" ").map(parseFloat), ratio = img.naturalWidth / img.naturalHeight;
  const w = sw || sh * ratio;
  return { img, w, h: w / ratio, opacity: Number(cs.opacity) || 0.18 };
}

/** Tiap lembar → satu halaman PDF (lembar yang panjang dipotong di batas baris). */
export async function sheetsToPdf(doc: Document, sheets: HTMLElement[], fileName: string, onSheet?: (n: number, all: number) => void): Promise<File> {
  if (!sheets.length) throw new Error("Halaman surat tidak terbuka");
  const { html2canvas, jspdf } = await loadPdfLibs();
  const paper = paperOf(doc), { w, h } = paper, orientation = w > h ? "landscape" : "portrait", format = Math.max(w, h) === 210 ? "a5" : "a4";
  await Promise.all([...doc.images].map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))));
  await doc.fonts.ready;
  // Huruf web digambar html2canvas dengan spasi rapat: PDF memakai Arial.
  const css = doc.createElement("style");
  css.textContent = ":is(" + SHEETS + "), :is(" + SHEETS + ") * { font-family: Arial, Helvetica, sans-serif !important; letter-spacing: normal !important; } :is(" + SHEETS + ") .no-print, .wm-off::before { display: none !important; }";
  doc.head.appendChild(css);
  const pdf = new jspdf.jsPDF({ orientation, unit: "mm", format, compress: true });
  try {
    for (const [index, page] of sheets.entries()) {
      onSheet?.(index + 1, sheets.length);
      const before = page.style.cssText;
      Object.assign(page.style, { boxShadow: "none", zoom: "", width: `${w}mm`, maxWidth: "none", minHeight: `${h - 1}mm` });
      let restore = () => {};
      try {
        restore = await flattenSvg(page);
        // Lembar panjang: logo samar digambar sendiri di tengah tiap halaman PDF, bukan sekali di tengah seluruh lembar.
        const limit = format === "a5" ? 2 : 1.35, long = page.offsetHeight / page.offsetWidth > (h / w) * limit;
        const mark = long ? await watermarkOf(page) : null;
        page.classList.toggle("wm-off", long);
        // Batas tinggi gambar di peramban ±32.000 px: dokumen sangat panjang dipotret lebih kecil, atau dicetak langsung.
        const scale = Math.min(2, 31000 / page.offsetHeight);
        if (scale < 1.1) throw new Error("Dokumen terlalu panjang untuk Unduh PDF. Persempit tanggalnya, atau tekan Cetak lalu pilih Simpan sebagai PDF.");
        const shot = await html2canvas(page, { scale, backgroundColor: "#ffffff", windowWidth: Math.ceil((w * 96) / 25.4) + 100, logging: false });
        const full = Math.floor((shot.width * h) / w);
        if (index) pdf.addPage(format, orientation);
        if (!long) {
          // Lewat sedikit dari satu halaman: diperkecil supaya tetap satu lembar.
          const fit = Math.min(1, full / shot.height), width = w * fit;
          pdf.addImage(shot.toDataURL("image/jpeg", 0.92), "JPEG", (w - width) / 2, 0, width, (shot.height * width) / shot.width);
        } else {
          // Surat panjang: dipotong di batas baris tabel / paragraf, bukan di tengah tulisan. Halaman lanjutan diberi jarak atas.
          const box = page.getBoundingClientRect(), ratio = shot.width / box.width, gap = Math.round((shot.width * 12) / w);
          const cuts = [...page.querySelectorAll<HTMLElement>("tr, :scope > *:not(table)")].map((el) => Math.ceil((el.getBoundingClientRect().bottom - box.top) * ratio) + 1).sort((x, y) => x - y);
          for (let top = 0, n = 0; top < shot.height - 8; n++) {
            const room = full - (n ? gap : 0) - gap;
            const end = shot.height - top <= room + gap ? shot.height : cuts.filter((c) => c > top + room / 2 && c <= top + room).pop() ?? top + room;
            const part = doc.createElement("canvas");
            part.width = shot.width;
            part.height = full;
            const ctx = part.getContext("2d")!, offset = n ? gap : 0, size = end - top;
            ctx.fillStyle = "#fff";
            ctx.fillRect(0, 0, part.width, full);
            ctx.drawImage(shot, 0, top, shot.width, size, 0, offset, shot.width, size);
            if (mark) {
              ctx.globalAlpha = mark.opacity;
              ctx.globalCompositeOperation = "multiply";
              ctx.drawImage(mark.img, (part.width - mark.w * ratio) / 2, (full - mark.h * ratio) / 2, mark.w * ratio, mark.h * ratio);
            }
            if (n) pdf.addPage(format, orientation);
            pdf.addImage(part.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, w, h);
            top = end;
          }
        }
      } finally {
        restore();
        page.classList.remove("wm-off");
        page.style.cssText = before;
      }
    }
  } finally {
    css.remove();
  }
  return new File([pdf.output("blob")], fileName, { type: "application/pdf" });
}

export async function printPageToPdf(url: string, fileName: string): Promise<File> {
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
    const doc = frame.contentDocument, page = doc?.querySelector<HTMLElement>(".print-page");
    if (!doc || !page) throw new Error("Halaman surat tidak terbuka");
    return await sheetsToPdf(doc, [page], fileName);
  } finally { frame.remove(); }
}
