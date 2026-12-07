"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/** `secret`: password sementara yang perlu dibacakan/disalin (ditampilkan dalam kotak tersendiri, sekali saja). */
export type FormState = { error?: string; ok?: string; secret?: { label: string; login: string; value: string } } | undefined;

export function FormMessage({ state }: { state: FormState }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (state?.error || state?.ok) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [state]);
  if (state?.error) return <p ref={ref as RefObject<HTMLParagraphElement>} className="alert alert-error" role="alert">{state.error}</p>;
  if (state?.ok && state.secret) {
    return (
      <div ref={ref as RefObject<HTMLDivElement>} className="secret-wrap" role="status">
        <p className="alert alert-ok">{state.ok}</p>
        <SecretBox {...state.secret} />
      </div>
    );
  }
  if (state?.ok) return <p ref={ref as RefObject<HTMLParagraphElement>} className="alert alert-ok" role="status">{state.ok}</p>;
  return null;
}

function charKind(c: string): "digit" | "upper" | "lower" | "symbol" {
  if (/\d/.test(c)) return "digit";
  if (/[A-Z]/.test(c)) return "upper";
  if (/[a-z]/.test(c)) return "lower";
  return "symbol";
}

const KIND_LABEL = { lower: "huruf kecil", upper: "HURUF BESAR", digit: "angka", symbol: "tanda / simbol" } as const;

/**
 * Kotak password sementara: tiap karakter di kotak sendiri (huruf monospace besar, angka oranye,
 * huruf besar & simbol diberi warna lain), dikelompokkan per 4 hanya secara visual, dengan tombol Salin.
 */
export function SecretBox({ label, login, value }: { label: string; login: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const chars = Array.from(value);
  const kinds = new Set(chars.map(charKind));
  const groups: string[][] = [];
  chars.forEach((c, i) => (i % 4 === 0 ? groups.push([c]) : groups[groups.length - 1].push(c)));

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Cadangan bila Clipboard API tidak tersedia (bukan https / izin ditolak).
      const t = document.createElement("textarea");
      t.value = value;
      t.setAttribute("readonly", "");
      t.style.position = "fixed";
      t.style.opacity = "0";
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="secret-box">
      <div className="secret-head">
        <span className="secret-label">{label}</span>
        <span className="secret-login">Masuk dengan: <b>{login}</b></span>
      </div>
      <div className="secret-row">
        <div className="secret-value" role="img" aria-label={`Password: ${chars.map((c) => `${c} (${KIND_LABEL[charKind(c)]})`).join(", ")}`}>
          {groups.map((g, gi) => (
            <span key={gi} className="secret-group">
              {g.map((c, ci) => (
                <span key={ci} className={`secret-char is-${charKind(c)}`}>{c === " " ? "␣" : c}</span>
              ))}
            </span>
          ))}
        </div>
        <button type="button" className="btn btn-blue btn-sm secret-copy" onClick={copy}>
          {copied ? "Tersalin ✓" : "Salin"}
        </button>
      </div>
      <p className="secret-legend">
        <span>{chars.length} karakter, diketik tanpa spasi (jarak antarkelompok hanya agar mudah dibaca).</span>
        {(["lower", "upper", "digit", "symbol"] as const).filter((k) => kinds.has(k)).map((k) => (
          <span key={k} className={`secret-key is-${k}`}>{KIND_LABEL[k]}</span>
        ))}
      </p>
    </div>
  );
}
