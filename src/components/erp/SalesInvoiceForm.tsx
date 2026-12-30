"use client";

// Form invoice penjualan (sama seperti app lama): nomor otomatis per penerbit (boleh diisi sendiri, mis. sama dengan faktur Zahir),
// barang × harga, PPN %, uang muka persen / nominal, rekening, penanda tangan. Bisa diisi dari surat penawaran.
import { useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { BankPicker } from "@/components/erp/QuotationForm";
import { recordSalesInvoicePayment, saveSalesInvoice } from "@/app/akuntansi/actions/documents";
import type { Signer } from "@/lib/erp/quotation";
import { invoiceTotals, lineAmount, PAYMENT_METHODS, type InvoiceFormValue } from "@/lib/erp/salesInvoice";
import { isGradeVariant, parseSetName, setName } from "@/lib/erp/uditchSet";
import { Select, type SelectOption } from "@/components/ui/Select";
import { serviceOptions } from "@/lib/erp/services";
import { ItemButtonPicker, type PickOption } from "@/components/erp/ItemButtonPicker";

const MANUAL = "__manual__";
const SERVICE_PREFIX = "__jasa__:";
/** Tombol cepat charge ke pelanggan (24/12/2026) dengan keterangan bawaan yang bisa diubah. */
const CHARGES = [
  { name: "Charge salah muat", keterangan: "Biaya muat ulang / tukar barang karena salah pesan" },
  { name: "Charge retur barang", keterangan: "Biaya angkut & bongkar barang yang dikembalikan" },
];
/** Paving tanpa mutu di namanya = mutu baku K-350 (ditampilkan di pilihan). */
const gradeLabel = (name: string) => /^paving\b/i.test(name) && !/k\s*-?\s*\d{3}/i.test(name) ? `${name} · K-350` : name;

const num = (s: string) => { const t = s.replace(/\./g, "").replace(",", ".").trim(); const n = Number(t); return t && Number.isFinite(n) ? n : null; };
const rp = (n: number) => `Rp ${Math.round(n).toLocaleString("id-ID")}`;

/** suggest = saran harga (U-Ditch: Profit 80%); staf tetap mengisi harganya sendiri. */
export type StockPick = { name: string; unit: string; stock: number; suggest?: number };
export type CustomerPick = { name: string; phone: string; address: string };

/**
 * stockItems: barang yang boleh dijual (daftar stok, keputusan pemilik 30/11/2026) — invoice IB / U-Ditch hanya memilih dari sini.
 * customers: pelanggan terdaftar; nama baru bisa langsung didaftarkan sebagai pelanggan.
 */
export function SalesInvoiceForm({ initial, signers, products, nextNumber, issuers, stockItems, customers }: { initial: InvoiceFormValue; signers: Signer[]; products: string[]; nextNumber: Record<string, string>; issuers: { key: string; label: string }[]; stockItems?: StockPick[]; customers?: CustomerPick[] }) {
  const [f, setF] = useState(initial);
  const [register, setRegister] = useState(true);
  const set = (patch: Partial<InvoiceFormValue>) => setF((x) => ({ ...x, ...patch }));
  const setItem = (i: number, patch: Partial<InvoiceFormValue["items"][number]>) => set({ items: f.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });
  const fleet = f.issuer === "eib";
  const fromStock = Boolean(stockItems?.length) && (f.issuer === "ib" || f.issuer === "ud");
  const stockBy = new Map((stockItems ?? []).map((s) => [s.name.toLowerCase(), s]));
  const custBy = new Map((customers ?? []).map((c) => [c.name.toLowerCase(), c]));
  const knownCustomer = !customers || !f.customerName.trim() || custBy.has(f.customerName.trim().toLowerCase());
  const pickCustomer = (name: string) => {
    const c = custBy.get(name.trim().toLowerCase());
    set({ customerName: name, ...(c ? { customerPhone: f.customerPhone || c.phone, customerAddress: f.customerAddress || c.address } : {}) });
  };
  const pickItem = (i: number, name: string) => {
    const s = stockBy.get(name.trim().toLowerCase());
    setItem(i, { name: s?.name ?? name, ...(s ? { unit: s.unit } : {}) });
  };
  // Pilihan barang (07/12/2026): nama tidak diketik — pilih barang & varian dari daftar stok, Set U-Ditch LD/HD,
  // atau "Bukan dari stok barang" lalu ketik nama sendiri. Grade B / Reject juga bisa dipilih di invoice (20/12/2026).
  const [manual, setManual] = useState<Set<number>>(() => new Set(f.items.map((it, i) => (it.name.trim() && !stockBy.has(it.name.trim().toLowerCase()) && !parseSetName(it.name) ? i : -1)).filter((i) => i >= 0)));
  const sellable = (stockItems ?? []).filter((s) => !isGradeVariant(s.name));
  // Jasa pemasangan per produk + ongkos kirim / bongkar (sama dengan app kirim, 15/12/2026).
  const SERVICES = serviceOptions(sellable.map((s) => s.name));
  const pickOptions: SelectOption[] = [
    ...sellable.map((s) => ({ value: s.name, label: gradeLabel(s.name), hint: `stok ${s.stock.toLocaleString("id-ID")} ${s.unit}`, group: "Barang stok" })),
    ...sellable.filter((s) => /^u-?ditch\s+\d/i.test(s.name)).flatMap((s) => (["LD", "HD"] as const).map((g) => ({ value: setName(s.name, g), label: setName(s.name, g), group: "Set U-Ditch (1 U-Ditch + 2 Cover)" }))),
    ...SERVICES.map((j) => ({ value: `${SERVICE_PREFIX}${j.name}`, label: j.name, hint: `per ${j.unit}`, group: "Jasa" })),
    // Grade B & Reject bisa dijual langsung dari invoice (pemilik 20/12/2026, sama dengan app kirim): mengurangi stok varian itu saat dikirim.
    ...(stockItems ?? []).filter((s) => isGradeVariant(s.name)).map((s) => ({ value: s.name, label: s.name, hint: `stok ${s.stock.toLocaleString("id-ID")} ${s.unit}`, group: "Grade B & Reject" })),
    { value: MANUAL, label: "Bukan dari stok barang (ketik nama sendiri)", group: "Lainnya" },
  ];
  // Tombol pilih barang (22/12/2026, sama dengan app kirim): kategori → ukuran / tipe → warna → mutu.
  const buttonOptions: PickOption[] = pickOptions.filter((o) => o.value !== MANUAL).map((o) => {
    if (o.value.startsWith(SERVICE_PREFIX)) return { value: o.value, name: o.label, category: "Jasa & ongkos", parts: [o.label] };
    const set = parseSetName(o.value);
    if (set) return { value: o.value, name: o.value, category: "Set U-Ditch", parts: [set.uditch, `Cover ${set.grade}`] };
    return { value: o.value, name: o.value };
  });
  const serviceValue = (it: InvoiceFormValue["items"][number]) => SERVICES.some((j) => j.name === it.name) ? `${SERVICE_PREFIX}${it.name}` : null;
  const pickValue = (i: number, it: InvoiceFormValue["items"][number]) => (manual.has(i) ? serviceValue(it) ?? MANUAL : it.name);
  const choose = (i: number, value: string) => {
    if (value === MANUAL) { setManual((m) => new Set(m).add(i)); setItem(i, { name: "" }); return; }
    const service = SERVICES.find((j) => `${SERVICE_PREFIX}${j.name}` === value);
    if (service) { setManual((m) => new Set(m).add(i)); setItem(i, { name: service.name, unit: service.unit }); return; }
    setManual((m) => { const n = new Set(m); n.delete(i); return n; });
    if (parseSetName(value)) setItem(i, { name: value, unit: "set" });
    else pickItem(i, value);
  };
  // Tombol cepat charge: baris kosong dibuang, nomor baris "bukan dari stok" ikut digeser.
  const addCharge = (c: (typeof CHARGES)[number]) => {
    const kept = f.items.map((it, i) => ({ it, i })).filter(({ it }) => it.name.trim() || it.price.trim());
    setManual(new Set([...kept.flatMap(({ i }, j) => (manual.has(i) ? [j] : [])), kept.length]));
    set({ items: [...kept.map(({ it }) => it), { name: c.name, unit: "kali", quantity: "1", price: "", keterangan: c.keterangan }] });
  };
  // Diskon (07/12/2026): per barang dan keseluruhan, masing-masing persen atau nominal Rp.
  const lineOf = (i: InvoiceFormValue["items"][number]) => ({ name: i.name, unit: i.unit, quantity: num(i.quantity) ?? 0, price: num(i.price) ?? 0, ...(i.discountMode === "nominal" ? { discountAmount: num(i.discount ?? "") ?? 0 } : { discount: num(i.discount ?? "") ?? 0 }) });
  const dv = num(f.discountValue ?? "") ?? 0;
  const t = invoiceTotals(f.items.map(lineOf), num(f.ppnPercent) ?? 0, f.dpMode === "persen" ? num(f.downPaymentPercent) : null, f.dpMode === "nominal" ? num(f.downPaymentAmount) : null, f.discountMode === "nominal" ? { discountAmount: dv } : { discountPercent: dv });
  const modeSwitch = (mode: "persen" | "nominal" | undefined, onPick: (m: "persen" | "nominal") => void) => <span className="seg" style={{ marginTop: 2 }}>{([["persen", "%"], ["nominal", "Rp"]] as const).map(([k, l]) => <button key={k} type="button" className={`seg-btn${(mode ?? "persen") === k ? " is-on" : ""}`} onClick={() => onPick(k)}>{l}</button>)}</span>;
  const field = (label: string, key: keyof InvoiceFormValue, placeholder?: string) => (
    <div className="field"><label htmlFor={`i-${key}`}>{label}</label><input id={`i-${key}`} value={String(f[key] ?? "")} onChange={(e) => set({ [key]: e.target.value } as Partial<InvoiceFormValue>)} placeholder={placeholder} /></div>
  );
  return (
    <ActionForm action={saveSalesInvoice} className="form-section">
      {f.id && <input type="hidden" name="id" value={f.id} />}
      {(["number", "issuer", "invoiceDate", "quotationId", "customerName", "customerAddress", "customerPhone", "poNumber", "ppnPercent", "dpMode", "downPaymentPercent", "downPaymentAmount", "note", "bankName", "bankAccount", "signerId", "signerName", "route", "shipDate", "discountMode", "discountValue"] as const).map((k) => <input key={k} type="hidden" name={k} value={String(f[k] ?? "")} />)}
      <input type="hidden" name="items" value={JSON.stringify(f.items.map((it, i) => (manual.has(i) ? { ...it, manual: true } : it)))} />
      {customers && !knownCustomer && register && <input type="hidden" name="registerCustomer" value="on" />}
      <div className="form-grid">
        <div className="field"><label htmlFor="i-iss">Penerbit</label>
          <select id="i-iss" value={f.issuer} disabled={Boolean(f.id)} onChange={(e) => set({ issuer: e.target.value })}>{issuers.map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}</select>
        </div>
        <div className="field"><label htmlFor="i-number">No. invoice</label><input id="i-number" value={f.number} onChange={(e) => set({ number: e.target.value })} placeholder={nextNumber[f.issuer] ? `Otomatis: ${nextNumber[f.issuer]}` : "Otomatis"} /><span className="help">Kosongkan untuk nomor otomatis; isi bila ingin sama dengan faktur Zahir.</span></div>
        <div className="field"><label htmlFor="i-date">Tanggal</label><input id="i-date" type="date" value={f.invoiceDate} onChange={(e) => set({ invoiceDate: e.target.value })} required /></div>
        <div className="field"><label htmlFor="i-customerName">Kepada (nama pelanggan)</label>
          <input id="i-customerName" list={customers ? "i-customers" : undefined} value={f.customerName} onChange={(e) => pickCustomer(e.target.value)} autoComplete="off" />
          {customers && <datalist id="i-customers">{customers.map((c) => <option key={c.name} value={c.name}>{c.phone}</option>)}</datalist>}
          {customers && !knownCustomer && (
            <label className="small" style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}>
              <input type="checkbox" checked={register} onChange={(e) => setRegister(e.target.checked)} /> Pelanggan baru — daftarkan sebagai pelanggan
            </label>
          )}
        </div>
        <div className="field"><label htmlFor="i-addr">Alamat</label><textarea id="i-addr" rows={2} value={f.customerAddress} onChange={(e) => set({ customerAddress: e.target.value })} /></div>
        {field("No. telp", "customerPhone")}
        {field("No. PO pelanggan", "poNumber")}
        {fleet && field("Rute", "route", "mis. Purwakarta – Bekasi")}
        {fleet && <div className="field"><label htmlFor="i-ship">Tanggal kirim</label><input id="i-ship" type="date" value={f.shipDate ?? ""} onChange={(e) => set({ shipDate: e.target.value })} /></div>}
      </div>

      <h3 className="form-sub">Barang</h3>
      <datalist id="i-products">{(fromStock ? stockItems!.map((s) => s.name) : products).map((p) => <option key={p} value={p} />)}</datalist>
      {fromStock && <p className="small muted" style={{ margin: "0 0 6px" }}>Barang dipilih dari daftar stok (ketik untuk mencari). Satuan terisi otomatis.</p>}
      <div className="admin-table">
        <table>
          <thead><tr><th style={{ width: 28 }}>No</th>{fleet && <th style={{ width: 120 }}>No. polisi</th>}{fleet && <th style={{ width: 120 }}>Sopir</th>}<th>{fleet ? "Uraian jasa (mis. Ongkos kirim Purwakarta–Bekasi)" : "Nama barang"}</th>{fleet && <th>Barang dibawa / qty</th>}<th style={{ width: 100 }}>Banyaknya</th><th style={{ width: 80 }}>Satuan</th><th style={{ width: 140 }}>Harga satuan (Rp)</th><th style={{ width: 130 }}>Diskon</th><th className="num">Jumlah</th><th /></tr></thead>
          <tbody>
            {f.items.map((it, i) => {
              const q = num(it.quantity), p = num(it.price);
              const suggest = fromStock && !manual.has(i) ? stockBy.get(it.name.trim().toLowerCase())?.suggest : undefined;
              return (
                <tr key={i}>
                  <td>{i + 1}</td>
                  {fleet && <td><input value={it.plateNumber ?? ""} onChange={(e) => setItem(i, { plateNumber: e.target.value })} aria-label="No. polisi" /></td>}
                  {fleet && <td><input value={it.driverName ?? ""} onChange={(e) => setItem(i, { driverName: e.target.value })} aria-label="Sopir" /></td>}
                  <td>{fromStock ? <>
                      <ItemButtonPicker options={buttonOptions} value={pickValue(i, it)} manual={pickValue(i, it) === MANUAL} onManual={() => choose(i, MANUAL)} onChange={(v) => choose(i, v)} />
                      <Select value={pickValue(i, it)} onChange={(v: string) => choose(i, v)} options={pickOptions} searchable menuWidth={380} placeholder="Pilih barang & varian…" aria-label="Nama barang" />
                      {manual.has(i) && <input value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} aria-label="Nama barang (bukan dari stok)" placeholder="Ketik nama barang (bukan dari stok)" style={{ minWidth: 220, marginTop: 4 }} />}
                    </> : <input list="i-products" value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} aria-label="Nama barang" style={{ minWidth: 220 }} />}
                    {fromStock && it.name.trim() && !manual.has(i) && !parseSetName(it.name) && (stockBy.has(it.name.trim().toLowerCase())
                      ? <div className="small muted">stok {stockBy.get(it.name.trim().toLowerCase())!.stock.toLocaleString("id-ID")} {stockBy.get(it.name.trim().toLowerCase())!.unit}</div>
                      : <div className="small" style={{ color: "#b42318" }}>Tidak ada di daftar stok</div>)}
                    {!fleet && <input value={it.keterangan ?? ""} onChange={(e) => setItem(i, { keterangan: e.target.value })} aria-label="Keterangan barang" placeholder="Keterangan (opsional), mis. 65,45 m² + jasa bongkar 1 rit" maxLength={300} style={{ minWidth: 220, marginTop: 4, fontSize: 13 }} />}</td>
                  {fleet && <td><input value={it.cargo ?? ""} onChange={(e) => setItem(i, { cargo: e.target.value })} aria-label="Barang dibawa" placeholder="U-Ditch 40×60 · 20 pcs" /></td>}
                  <td><input inputMode="decimal" value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} aria-label="Banyaknya" /></td>
                  <td><input value={it.unit} onChange={(e) => setItem(i, { unit: e.target.value })} aria-label="Satuan" /></td>
                  <td><input inputMode="numeric" value={it.price} onChange={(e) => setItem(i, { price: e.target.value })} aria-label="Harga" />
                    {suggest != null && p !== suggest && <button type="button" className="link-btn small" style={{ whiteSpace: "nowrap" }} title="Saran harga jual (profit 80%). Klik untuk memakai; harga tetap bisa diubah." onClick={() => setItem(i, { price: String(suggest) })}>Saran {rp(suggest)}</button>}</td>
                  <td><input inputMode="decimal" value={it.discount ?? ""} onChange={(e) => setItem(i, { discount: e.target.value })} aria-label="Diskon barang" placeholder={it.discountMode === "nominal" ? "Rp / satuan" : "%"} />{modeSwitch(it.discountMode, (m) => setItem(i, { discountMode: m }))}</td>
                  <td className="num">{q != null && p != null ? rp(lineAmount(lineOf(it))) : "-"}</td>
                  <td><button type="button" className="link-btn" aria-label="Hapus baris" disabled={f.items.length < 2} onClick={() => { set({ items: f.items.filter((_, j) => j !== i) }); setManual((m) => new Set([...m].filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)))); }}>×</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => set({ items: [...f.items, { name: "", unit: "pcs", quantity: "", price: "" }] })}>+ Tambah barang</button>
      {/* Charge ke pelanggan (pemilik 24/12/2026, sama dengan app kirim): bukan barang — tidak masuk PO / stok. */}
      {fromStock && <span className="small" style={{ marginLeft: 8 }}>Charge: {CHARGES.map((c) => <button key={c.name} type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 6 }} onClick={() => addCharge(c)}>+ {c.name}</button>)}</span>}

      <div className="form-grid" style={{ marginTop: 12 }}>
        <div className="field"><label htmlFor="i-disc">Diskon keseluruhan {f.discountMode === "nominal" ? "(Rp)" : "(%)"}</label><input id="i-disc" inputMode="decimal" value={f.discountValue ?? ""} onChange={(e) => set({ discountValue: e.target.value })} placeholder={f.discountMode === "nominal" ? "Potongan Rp sebelum PPN" : "Kosong = tanpa diskon"} />{modeSwitch(f.discountMode, (m) => set({ discountMode: m }))}</div>
        <div className="field"><label htmlFor="i-ppn">PPN (%)</label><input id="i-ppn" inputMode="decimal" value={f.ppnPercent} onChange={(e) => set({ ppnPercent: e.target.value })} placeholder="0 = tanpa PPN" /></div>
        <div className="field"><label>Uang muka</label>
          <div className="seg">{([["none", "Tidak ada"], ["persen", "Persen"], ["nominal", "Nominal"]] as const).map(([k, l]) => <label key={k} className={`seg-btn${f.dpMode === k ? " is-on" : ""}`}><input type="radio" checked={f.dpMode === k} onChange={() => set({ dpMode: k })} /> {l}</label>)}</div>
        </div>
        {f.dpMode === "persen" && field("Uang muka (%)", "downPaymentPercent", "mis. 30")}
        {f.dpMode === "nominal" && field("Uang muka (Rp)", "downPaymentAmount")}
        <dl className="kv field">
          {t.discount > 0 && <><dt>Subtotal</dt><dd className="num">{rp(t.subtotal)}</dd><dt>Diskon</dt><dd className="num">-{rp(t.discount)}</dd></>}
          <dt>Total</dt><dd className="num">{rp(t.total)}</dd>
          {t.ppn > 0 && <><dt>PPN</dt><dd className="num">{rp(t.ppn)}</dd></>}
          <dt><b>Grand total</b></dt><dd className="num"><b>{rp(t.grandTotal)}</b></dd>
          {t.downPayment !== null && <><dt>Uang muka</dt><dd className="num">{rp(t.downPayment)}</dd><dt><b>Sisa</b></dt><dd className="num"><b>{rp(t.remaining ?? 0)}</b></dd></>}
        </dl>
        <div className="field full"><label htmlFor="i-note">Catatan</label><textarea id="i-note" rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} /></div>
        {fleet ? <p className="field full small muted">Rekening invoice angkutan: BCA A/N CEPI SEPTIAN KUSUMAH 2313318109 (otomatis).</p> : <BankPicker name={f.bankName} account={f.bankAccount} onChange={(bankName, bankAccount) => set({ bankName, bankAccount })} />}
        <div className="field"><label htmlFor="i-signer">Ditandatangani oleh</label>
          <select id="i-signer" value={f.signerId} onChange={(e) => { const p = signers.find((s) => String(s.id) === e.target.value); set({ signerId: e.target.value, signerName: p?.name ?? f.signerName }); }}>
            <option value="">— Pilih akun (TTD otomatis) —</option>
            {signers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.hasSignature ? "" : " (belum ada gambar TTD)"}</option>)}
          </select>
        </div>
        {field("Nama di invoice", "signerName")}
      </div>
      <div className="form-actions"><SubmitButton>{f.id ? "Simpan perubahan" : "Simpan invoice"}</SubmitButton></div>
    </ActionForm>
  );
}

type PayRow = { amount: string; paidAt: string; method: string; note: string; byName?: string | null };
/** Pembayaran invoice — DP bisa beberapa kali (12/12/2026): tiap pembayaran satu baris; disimpan sebagai daftar lengkap. */
export function SalesInvoicePaymentForm({ id, grandTotal, downPayment = null, payments, defaultMethod, methods = PAYMENT_METHODS, today }: { id: string; grandTotal: number; downPayment?: number | null; payments: { amount: number; paidAt: string; method: string | null; note: string | null; byName?: string | null }[]; defaultMethod?: string | null; methods?: readonly string[]; today: string }) {
  const method0 = defaultMethod ?? methods[0];
  const [rows, setRows] = useState<PayRow[]>(() => payments.length ? payments.map((p) => ({ amount: String(p.amount), paidAt: p.paidAt, method: p.method ?? method0, note: p.note ?? "", byName: p.byName })) : [{ amount: String(downPayment ?? grandTotal), paidAt: today, method: method0, note: "" }]);
  const num = (v: string) => Number(v.replace(/[^\d]/g, "")) || 0;
  const total = rows.reduce((t, r) => t + num(r.amount), 0);
  const set = (i: number, patch: Partial<PayRow>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const add = (amount: number) => setRows([...rows, { amount: String(Math.max(0, amount)), paidAt: today, method: rows.at(-1)?.method ?? method0, note: "" }]);
  const opts = (m: string) => (m && !methods.includes(m) ? [m, ...methods] : methods);
  return (
    <ActionForm action={recordSalesInvoicePayment} className="form-section">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="payments" value={JSON.stringify(rows.map((r) => ({ amount: num(r.amount), paidAt: r.paidAt, method: r.method, note: r.note, byName: r.byName ?? undefined })))} />
      <div className="admin-table"><table>
        <thead><tr><th>#</th><th className="num">Jumlah (Rp)</th><th>Tanggal bayar</th><th>Cara bayar</th><th>Catatan</th><th /></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i}>
            <td>{rows.length > 1 ? `DP ${i + 1}` : "1"}</td>
            <td><input inputMode="numeric" aria-label={`Jumlah pembayaran ${i + 1}`} value={r.amount} onChange={(e) => set(i, { amount: e.target.value })} style={{ width: 130 }} /></td>
            <td><input type="date" aria-label={`Tanggal pembayaran ${i + 1}`} value={r.paidAt} onChange={(e) => set(i, { paidAt: e.target.value })} /></td>
            <td><select aria-label={`Cara bayar ${i + 1}`} value={r.method} onChange={(e) => set(i, { method: e.target.value })}>{opts(r.method).map((m) => <option key={m}>{m}</option>)}</select></td>
            <td><input aria-label={`Catatan pembayaran ${i + 1}`} value={r.note} onChange={(e) => set(i, { note: e.target.value })} /></td>
            <td><button type="button" className="link-btn" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Hapus</button></td>
          </tr>))}</tbody>
      </table></div>
      <p className="small">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => add(rows.length ? grandTotal - total : downPayment ?? grandTotal)}>+ Tambah pembayaran (DP {rows.length + 1})</button>{" "}
        {rows.length > 0 && total < grandTotal && <button type="button" className="link-btn" onClick={() => add(grandTotal - total)}>Pelunasan {rp(grandTotal - total)}</button>}
      </p>
      <p className="small">Total dibayar <b>{rp(total)}</b> · {total >= grandTotal ? <b>LUNAS</b> : total > 0 ? <>status DP · sisa <b>{rp(grandTotal - total)}</b></> : "hapus semua baris untuk menghapus catatan bayar"}</p>
      <div className="form-actions"><SubmitButton>Simpan pembayaran</SubmitButton></div>
    </ActionForm>
  );
}
