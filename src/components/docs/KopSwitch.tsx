"use client";

import { useEffect, useRef, useState } from "react";

/** Di halaman cetak: pakai kop surat atau kosongan (kelas `polos` di .print-wrap; ?kop=0 = langsung kosongan). */
export function KopSwitch() {
  const ref = useRef<HTMLSpanElement>(null);
  const [polos, setPolos] = useState(false);
  useEffect(() => { if (new URLSearchParams(window.location.search).get("kop") === "0") setPolos(true); }, []);
  useEffect(() => { ref.current?.closest(".print-wrap")?.classList.toggle("polos", polos); }, [polos]);
  return (
    <span className="seg" ref={ref}>
      {([[false, "Dengan kop"], [true, "Tanpa kop"]] as const).map(([v, label]) => <button key={label} type="button" className={`seg-btn${polos === v ? " is-on" : ""}`} onClick={() => setPolos(v)}>{label}</button>)}
    </span>
  );
}
