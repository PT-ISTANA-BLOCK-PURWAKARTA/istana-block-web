// Pratinjau lampiran Word (.docx) di email (permintaan pemilik 26/12/2026). Hanya di peramban.
// Isi digambar di dalam iframe ber-sandbox TANPA allow-scripts dan dengan CSP ketat, jadi dokumen dari luar tidak bisa
// menjalankan skrip di halaman internal maupun memuat gambar pelacak dari internet.
// Pustaka (docx-preview 0.4.1 Apache-2.0 + jszip) dari aset statis /vendor supaya tidak ikut bundel Worker.

type DocxPreview = { renderAsync(data: ArrayBuffer, body: HTMLElement, styles: HTMLElement | null, options: Record<string, unknown>): Promise<unknown> };

export const DOCX_MAX_BYTES = 10 * 1024 * 1024;
export const DOCX_SANDBOX = "allow-same-origin allow-popups allow-popups-to-escape-sandbox";
export const DOCX_SHELL = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; font-src data: blob:; style-src 'unsafe-inline'"><meta name="referrer" content="no-referrer"><base target="_blank"><style>body{margin:0;background:#e2e8f0}.docx-wrapper{background:none!important;padding:16px!important}.docx-wrapper>section.docx{margin-bottom:16px!important}</style></head><body></body></html>`;

const loading = new Map<string, Promise<void>>();
function loadScript(src: string): Promise<void> {
  let p = loading.get(src);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const el = document.createElement("script");
      el.src = src;
      el.onload = () => resolve();
      el.onerror = () => { loading.delete(src); el.remove(); reject(new Error(`Gagal memuat ${src}`)); };
      document.head.appendChild(el);
    });
    loading.set(src, p);
  }
  return p;
}

type Zip = { loadAsync(d: ArrayBuffer): Promise<{ file(name: string): { async(type: "string"): Promise<string> } | null }> };
const squash = (t: string | null) => (t ?? "").replace(/\s+/g, "");

/** docx-preview melewatkan gambar / kotak teks yang dikelompokkan tanpa pesan; bandingkan isi berkas dengan hasil gambar. */
async function hasMissingParts(data: ArrayBuffer, host: HTMLElement): Promise<boolean> {
  const zip = await (window as unknown as { JSZip: Zip }).JSZip.loadAsync(data);
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) return false;
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  // mc:Fallback = salinan isi yang sama untuk Word lama; jangan dihitung dua kali.
  const main = (tag: string) => [...doc.getElementsByTagName(tag)].filter((el) => {
    for (let n = el.parentElement; n; n = n.parentElement) if (n.localName === "Fallback") return false;
    return true;
  });
  const shown = squash(host.textContent);
  const textOf = (el: Element) => squash([...el.getElementsByTagName("w:t")].map((t) => t.textContent).join(""));
  return main("a:blip").length > host.querySelectorAll("img, image").length || main("w:txbxContent").some((b) => !shown.includes(textOf(b)));
}

/**
 * Gambar dokumen ke dalam iframe (srcDoc = DOCX_SHELL, sandbox = DOCX_SANDBOX) yang sudah selesai dimuat.
 * Hasil true = ada bagian dokumen yang tidak bisa ditampilkan.
 */
export async function renderDocx(frame: HTMLIFrameElement, data: ArrayBuffer): Promise<boolean> {
  await loadScript("/vendor/jszip-3.10.2.min.js");
  await loadScript("/vendor/docx-preview-0.4.1.min.js");
  const lib = (window as unknown as { docx: DocxPreview }).docx;
  const doc = frame.contentDocument;
  if (!doc) throw new Error("Bingkai pratinjau belum siap");
  const host = doc.createElement("div");
  doc.body.replaceChildren(host);
  await lib.renderAsync(data, host, null, { inWrapper: true, useBase64URL: true, renderAltChunks: false, renderComments: false, ignoreLastRenderedPageBreak: false });
  // Tautan hanya http(s) / mailto / tel; lainnya dimatikan.
  for (const a of host.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href") ?? "";
    if (href.startsWith("#")) a.setAttribute("target", "_self");
    else if (/^(https?:|mailto:|tel:)/i.test(href)) a.setAttribute("rel", "noopener noreferrer nofollow");
    else a.removeAttribute("href");
  }
  fitDocx(frame);
  return hasMissingParts(data, host).catch(() => false);
}

/** Perkecil halaman supaya muat selebar bingkai (HP); tidak pernah diperbesar. */
export function fitDocx(frame: HTMLIFrameElement): void {
  const wrap = frame.contentDocument?.querySelector<HTMLElement>(".docx-wrapper");
  if (!wrap) return;
  wrap.style.zoom = "1";
  const page = Math.max(0, ...[...wrap.querySelectorAll<HTMLElement>("section.docx")].map((s) => s.offsetWidth));
  if (page) wrap.style.zoom = String(Math.min(1, frame.clientWidth / (page + 48)));
}
