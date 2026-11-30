"use client";

// Tanda tangan pengguna (diatur pemilik), seperti app.kirimistanablock.com: unggah foto tanda tangan — latar putih / kertas
// otomatis dibuat transparan di peramban — atau gambar langsung dengan jari / mouse. Hasil PNG dikirim ke setUserSignature.
import { useEffect, useRef, useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { setUserSignature } from "@/app/internal/actions/users";

/** Foto → PNG transparan: piksel terang (kertas) jadi tembus, goresan dipertahankan; dipotong rapat ke goresan. */
async function cleanPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const scale = Math.min(1, 900 / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h);
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const lum = 0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2];
      // Terang (> 200) → tembus; peralihan 150–200 → setengah tembus agar tepi halus.
      const a = lum > 200 ? 0 : lum > 150 ? Math.round(((200 - lum) / 50) * 255) : 255;
      d.data[i + 3] = Math.min(d.data[i + 3], a);
      if (a > 40) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    }
    ctx.putImageData(d, 0, 0);
    if (x1 <= x0 || y1 <= y0) throw new Error("Tidak ada goresan tanda tangan di foto.");
    const pad = 6;
    const cx = Math.max(0, x0 - pad), cy = Math.max(0, y0 - pad), cw = Math.min(w, x1 + pad) - cx, ch = Math.min(h, y1 + pad) - cy;
    const out = document.createElement("canvas");
    out.width = cw; out.height = ch;
    out.getContext("2d")!.drawImage(c, cx, cy, cw, ch, 0, 0, cw, ch);
    return out.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function UserSignature({ userId, name, currentUrl }: { userId: number; name: string; currentUrl: string | null }) {
  const [data, setData] = useState("");
  const [err, setErr] = useState("");
  const [mode, setMode] = useState<"foto" | "gambar">("foto");
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  useEffect(() => {
    if (mode !== "gambar") return;
    const c = canvas.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.clientWidth * ratio;
    c.height = c.clientHeight * ratio;
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#0b2a6f";
  }, [mode]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  return (
    <div className="stack" style={{ gap: 8 }}>
      <strong className="small">Tanda tangan {name}</strong>
      {currentUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={currentUrl} alt={`Tanda tangan ${name}`} style={{ maxHeight: 64, maxWidth: 220, objectFit: "contain", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, padding: 4 }} />
      ) : <span className="small muted">Belum ada tanda tangan.</span>}
      <div className="seg">
        <label className={`seg-btn${mode === "foto" ? " is-on" : ""}`}><input type="radio" checked={mode === "foto"} onChange={() => { setMode("foto"); setData(""); }} /> Unggah foto</label>
        <label className={`seg-btn${mode === "gambar" ? " is-on" : ""}`}><input type="radio" checked={mode === "gambar"} onChange={() => { setMode("gambar"); setData(""); }} /> Gambar</label>
      </div>
      <ActionForm action={setUserSignature.bind(null, userId)} className="stack" style={{ gap: 8 }} resetOnOk>
        <input type="hidden" name="data" value={data} />
        {mode === "foto" ? (
          <input type="file" accept="image/*" aria-label={`Foto tanda tangan ${name}`} onChange={async (e) => {
            setErr(""); setData("");
            const f = e.target.files?.[0];
            if (!f) return;
            try { setData(await cleanPhoto(f)); } catch (x) { setErr(x instanceof Error ? x.message : "Foto tidak bisa dibaca."); }
          }} />
        ) : (
          <canvas ref={canvas} style={{ width: "100%", height: 140, border: "2px dashed #cbd5e1", borderRadius: 10, background: "#fff", touchAction: "none", cursor: "crosshair", display: "block" }} aria-label={`Kotak tanda tangan ${name}`}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; const ctx = e.currentTarget.getContext("2d")!; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); }}
            onPointerMove={(e) => { if (!drawing.current) return; const ctx = e.currentTarget.getContext("2d")!; const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); }}
            onPointerUp={() => { if (!drawing.current) return; drawing.current = false; setData(canvas.current!.toDataURL("image/png")); }} />
        )}
        {data && mode === "foto" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={data} alt="Pratinjau (latar putih sudah dihapus)" style={{ maxHeight: 70, maxWidth: 240, objectFit: "contain", background: "repeating-conic-gradient(#eef2f7 0 25%, #fff 0 50%) 0 0 / 12px 12px", border: "1px solid #e2e8f0", borderRadius: 6 }} />
        )}
        {err && <p className="small" style={{ color: "#b42318", margin: 0 }}>{err}</p>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <SubmitButton className="btn btn-blue btn-sm" pendingText="Menyimpan…">Simpan tanda tangan</SubmitButton>
          {mode === "gambar" && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { const c = canvas.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setData(""); }}>Ulangi</button>}
        </div>
      </ActionForm>
      {currentUrl && (
        <ActionForm action={setUserSignature.bind(null, userId)}>
          <input type="hidden" name="hapus" value="1" />
          <SubmitButton className="link-btn" pendingText="Menghapus…">Hapus tanda tangan</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}
