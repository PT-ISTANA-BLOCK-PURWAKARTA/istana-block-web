"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { shrinkImage } from "@/components/admin/shrinkImage";
import { PushToggle } from "@/components/ops/push/PushToggle";
import { Icon } from "@/components/panel/Icon";
import { isDoc, linkify, MAX_BODY, MAX_FILES, pageCard, pollDelay, splitTags, suggestTags, TAG_ALL, tagQuery, type CardView, type Feed, type MessageView, type Person, type RoomView } from "@/lib/team/core";
import { DocPicker } from "./DocPicker";
import { teamPost } from "./post";
import { TeamDialog } from "./TeamDialog";

const API = "/api/pesan";
const ACCEPT = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx";
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", ...o });
const JAM = fmt({ hour: "2-digit", minute: "2-digit" });
const TGL = fmt({ day: "2-digit", month: "2-digit", year: "numeric" });
const HARI = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const day = (at: number) => TGL.format(at * 1000);
const when = (at: number) => (day(at) === TGL.format(Date.now()) ? JAM.format(at * 1000) : day(at));
const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`);
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase();

const cards = new Map<string, Promise<CardView>>();
function LinkCard({ path }: { path: string }) {
  const [card, setCard] = useState<CardView>(() => pageCard(path));
  useEffect(() => {
    if (pageCard(path)) return;
    let alive = true;
    if (!cards.has(path)) cards.set(path, fetch(`${API}?kartu=${encodeURIComponent(path)}`).then(async (r) => ((await r.json()) as { card?: CardView }).card ?? null).catch(() => { cards.delete(path); return null; }));
    void cards.get(path)!.then((c) => alive && setCard(c));
    return () => { alive = false; };
  }, [path]);
  if (!card) return <a className="tc-text" href={path} target="_blank" rel="noopener">Buka dokumen</a>;
  return (
    <a className="tc-card" href={path} target="_blank" rel="noopener">
      <Icon name="doc" size={18} /><span><b>{card.title}</b>{card.lines.map((l, i) => <small key={i}>{l}</small>)}</span>
    </a>
  );
}

const hosts = () => ["istanablock.com", "www.istanablock.com", window.location.host];

function Body({ text, names, myName }: { text: string; names: string[]; myName: string }) {
  const parts = useMemo(() => linkify(text, hosts()), [text]);
  // Tautan dokumen yang berdiri sendiri di satu baris cukup tampil sebagai kartu.
  const rest = useMemo(() => text.split("\n").filter((l) => { const p = linkify(l.trim(), hosts()); return !(p.length === 1 && p[0].internal && isDoc(p[0].href!)); }).join("\n").trim(), [text]);
  const shown = useMemo(() => linkify(rest, hosts()), [rest]);
  const paths = [...new Set(parts.filter((p) => p.internal && isDoc(p.href!)).map((p) => p.href!))].slice(0, 5);
  return (
    <>
      {rest && <p className="tc-text">{shown.map((p, i) => (p.href ? <a key={i} href={p.href} target="_blank" rel="noopener noreferrer">{p.text}</a> : splitTags(p.text, names).map((t, n) => (t.tag ? <b key={`${i}-${n}`} className={`tc-tag${t.tag === myName || t.tag === TAG_ALL ? " is-me" : ""}`}>{t.text}</b> : t.text))))}</p>}
      {paths.map((p) => <LinkCard key={p} path={p} />)}
    </>
  );
}

export function TeamChat({ me, people, initialRooms }: { me: { id: number; owner: boolean; canGroup: boolean }; people: Person[]; initialRooms: RoomView[] }) {
  const params = useSearchParams();
  const roomId = params.get("r");
  const share = !roomId && /^\/(?!\/)/.test(params.get("bagikan") ?? "") ? params.get("bagikan") : null;
  const [rooms, setRooms] = useState(initialRooms);
  const [messages, setMessages] = useState<MessageView[]>([]);
  const [reads, setReads] = useState<Record<number, number>>({});
  const [more, setMore] = useState(false);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [filter, setFilter] = useState("");
  const [caret, setCaret] = useState<number | null>(null); // posisi kursor; null = saran tag ditutup
  const [pick, setPick] = useState(0);
  const [dialog, setDialog] = useState<null | "baru" | "grup" | "info" | "dokumen">(null);

  const current = useRef(roomId);
  current.current = roomId;
  const cursor = useRef(0); // pesan terakhir yang datang dari daftar server (bukan dari kiriman sendiri, supaya tidak ada yang terlewat)
  const active = useRef(Date.now());
  const readSent = useRef(0);
  const nonce = useRef("");
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const keep = useRef<number | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const drafts = useRef<Record<string, string>>({});

  const names = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const allNames = useMemo(() => people.map((p) => p.name), [people]);
  const nameOf = useCallback((id: number | null) => (id && names.get(id)?.name) || "Akun lama", [names]);
  const titleOf = (r: RoomView) => (r.kind === "grup" ? r.name : nameOf(r.otherId));
  const room = rooms.find((r) => r.id === roomId) ?? null;

  const go = (id: string | null) => {
    // Datang dari tombol "Kirim ke tim": tautan dokumen langsung disiapkan di kotak pesan.
    if (id && share) drafts.current[id] = [drafts.current[id], window.location.origin + share].filter(Boolean).join("\n");
    window.history[id && roomId ? "replaceState" : "pushState"](null, "", id ? `/internal/pesan?r=${id}` : "/internal/pesan");
  };

  const merge = useCallback((list: MessageView[], gone: number[] = []) => {
    if (!list.length && !gone.length) return;
    setMessages((old) => {
      const map = new Map(old.map((m) => [m.id, m]));
      for (const m of list) map.set(m.id, m);
      for (const id of gone) { const m = map.get(id); if (m && !m.deleted) map.set(id, { ...m, deleted: true, body: "", files: [] }); }
      return [...map.values()].sort((a, b) => a.id - b.id);
    });
  }, []);

  /** Ambil yang baru untuk percakapan yang sedang dibuka (atau daftar saja). */
  const pull = useCallback(async () => {
    const id = current.current;
    const q = new URLSearchParams(id ? { ruang: id, ...(cursor.current ? { sejak: String(cursor.current) } : {}) } : {});
    let res: Response;
    try { res = await fetch(`${API}?${q}`); } catch { return setOffline(true); }
    const d = (await res.json().catch(() => ({}))) as Feed & { ok?: boolean; error?: string };
    if (current.current !== id) return;
    setOffline(false);
    if (!d.ok) { setError(d.error ?? "Gagal memuat pesan."); setLoaded(id); return; }
    const last = d.messages.at(-1)?.id ?? 0;
    if (last > cursor.current) { cursor.current = last; active.current = Date.now(); }
    const seeing = document.visibilityState === "visible";
    setRooms(d.rooms.map((r) => (r.id === id && seeing ? { ...r, unread: 0 } : r)));
    if (!id) return;
    merge(d.messages, d.deleted);
    setReads(d.reads);
    if (d.more !== undefined) setMore(d.more);
    setLoaded(id);
    if (seeing && cursor.current > Math.max(readSent.current, d.reads[me.id] ?? 0)) {
      const upTo = cursor.current;
      readSent.current = upTo;
      teamPost({ act: "baca", ruang: id, id: upTo }).catch(() => { if (readSent.current === upTo) readSent.current = 0; });
    }
  }, [me.id, merge]);

  // Ganti percakapan: kosongkan lalu muat.
  useEffect(() => {
    cursor.current = 0; readSent.current = 0; stick.current = true; keep.current = null; active.current = Date.now();
    setMessages([]); setReads({}); setMore(false); setError(""); setFiles([]); setCaret(null);
    setText(roomId ? drafts.current[roomId] ?? "" : "");
  }, [roomId]);

  // Cek berkala hanya selama halaman ini terlihat; notifikasi push memicu cek seketika.
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    let again = false;
    const loop = async () => {
      clearTimeout(timer);
      if (stop || document.visibilityState !== "visible") return;
      if (busy) { again = true; return; }
      busy = true;
      await pull().catch(() => setOffline(true));
      busy = false;
      if (stop) return;
      if (again) { again = false; return void loop(); }
      timer = setTimeout(loop, pollDelay(Date.now() - active.current));
    };
    const wake = () => { active.current = Date.now(); void loop(); };
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === "push" && String(e.data.tag ?? "").startsWith("pesan-")) wake();
      if (e.data?.type === "buka-pesan") {
        const r = new URL(e.data.url, window.location.origin).searchParams.get("r");
        if (r) window.history.pushState(null, "", `/internal/pesan?r=${encodeURIComponent(r)}`);
      }
    };
    void loop();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    navigator.serviceWorker?.addEventListener("message", onMsg);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener("visibilitychange", wake); window.removeEventListener("online", wake); navigator.serviceWorker?.removeEventListener("message", onMsg); };
  }, [pull, roomId]);

  // Tetap di bawah saat pesan baru datang; saat memuat pesan lama posisi baca tidak loncat.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (keep.current !== null) { el.scrollTop = el.scrollHeight - keep.current; keep.current = null; }
    else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, loaded]);

  // Kartu & gambar menambah tinggi belakangan: tetap di bawah bila memang sedang di bawah.
  useEffect(() => {
    const el = scroller.current, inner = el?.firstElementChild;
    if (!el || !inner) return;
    const ro = new ResizeObserver(() => { if (stick.current) el.scrollTop = el.scrollHeight; });
    ro.observe(inner); ro.observe(el);
    return () => ro.disconnect();
  }, [roomId]);

  async function older() {
    const id = roomId, first = messages[0]?.id;
    if (!id || !first) return;
    try {
      const d = (await (await fetch(`${API}?ruang=${id}&sebelum=${first}`)).json()) as Feed;
      if (current.current !== id) return;
      const el = scroller.current;
      keep.current = el ? el.scrollHeight - el.scrollTop : null;
      merge(d.messages);
      setMore(!!d.more);
    } catch { setError("Pesan lama gagal dimuat. Coba lagi."); }
  }

  function addFiles(list: File[]) {
    if (!list.length) return;
    nonce.current = "";
    const next = [...files, ...list];
    setError(next.length > MAX_FILES ? `Maksimal ${MAX_FILES} berkas per pesan.` : "");
    setFiles(next.slice(0, MAX_FILES));
  }

  async function send() {
    const id = roomId;
    if (!id || sending || (!text.trim() && !files.length)) return;
    setSending(true); setError("");
    // Kode yang sama dipakai saat mengulang kiriman yang gagal, jadi tidak dobel.
    nonce.current ||= crypto.randomUUID();
    try {
      const form = new FormData();
      form.set("ruang", id); form.set("isi", text); form.set("kode", nonce.current);
      for (const f of files) form.append("berkas", await shrinkImage(f));
      const d = await teamPost<{ message: MessageView }>(form);
      nonce.current = "";
      active.current = Date.now();
      delete drafts.current[id];
      if (current.current === id) { stick.current = true; merge([d.message]); setText(""); setFiles([]); }
      void pull();
    } catch (e) {
      if (current.current === id) setError(e instanceof Error ? e.message : "Pesan gagal dikirim.");
    } finally { setSending(false); }
  }

  async function remove(m: MessageView) {
    if (!window.confirm("Hapus pesan ini untuk semua anggota?")) return;
    try { await teamPost({ act: "hapus", id: m.id }); merge([], [m.id]); } catch (e) { setError(e instanceof Error ? e.message : "Gagal menghapus."); }
  }

  const shown = rooms.filter((r) => !filter.trim() || titleOf(r).toLowerCase().includes(filter.trim().toLowerCase()));
  const members = Object.keys(reads).map(Number);
  const lastMine = messages.findLast((m) => m.userId === me.id && !m.deleted)?.id;
  const typing = caret === null ? null : tagQuery(text, caret);
  const tags = typing ? suggestTags(typing.q, [...members.filter((id) => id !== me.id && names.has(id)).map(nameOf), ...(room?.kind === "grup" ? [TAG_ALL] : [])]) : [];
  const at = Math.min(pick, tags.length - 1);
  const addTag = (name: string) => {
    if (!typing || !roomId) return;
    const end = typing.start + name.length + 2;
    const next = `${text.slice(0, typing.start)}@${name} ${text.slice(caret!).replace(/^ /, "")}`.slice(0, MAX_BODY);
    nonce.current = ""; setText(next); drafts.current[roomId] = next; setCaret(null);
    requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(end, end); });
  };
  const phone = () => window.matchMedia("(pointer: coarse)").matches;

  return (
    <div className={`tc${roomId ? " is-open" : ""}`}>
      <section className="tc-side" aria-label="Daftar percakapan">
        <div className="tc-side-head">
          <h1>Pesan tim</h1>
          <button type="button" className="btn btn-blue btn-sm" onClick={() => setDialog("baru")}>+ Pesan</button>
          {me.canGroup && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDialog("grup")}>+ Grup</button>}
        </div>
        <input type="search" className="tc-filter" placeholder="Cari percakapan" aria-label="Cari percakapan" value={filter} onChange={(e) => setFilter(e.target.value)} />
        {share && <p className="tc-note" role="status">Pilih percakapan untuk mengirim dokumen ini.</p>}
        <ul className="tc-rooms">
          {shown.map((r) => (
            <li key={r.id}>
              <button type="button" className={`tc-room${r.unread ? " is-new" : ""}`} aria-current={r.id === roomId || undefined} onClick={() => r.id !== roomId && go(r.id)}>
                <span className={`tc-av${r.kind === "grup" ? " is-group" : ""}`} aria-hidden="true">{r.kind === "grup" ? <Icon name="users" size={18} /> : initials(titleOf(r))}</span>
                <span className="tc-room-mid"><b>{titleOf(r)}</b><small>{r.preview ? `${r.lastBy === me.id ? "Anda: " : r.kind === "grup" ? `${nameOf(r.lastBy).split(" ")[0]}: ` : ""}${r.preview}` : "Belum ada pesan"}</small></span>
                <span className="tc-room-end"><time>{r.preview ? when(r.at) : ""}</time>{r.unread > 0 && <b className="tb-n" aria-label={`${r.unread} belum dibaca`}>{r.unread > 99 ? "99+" : r.unread}</b>}</span>
              </button>
            </li>
          ))}
        </ul>
        {!shown.length && <p className="tc-empty">{rooms.length ? "Tidak ada percakapan dengan nama itu." : "Belum ada percakapan. Tekan “+ Pesan” untuk menyapa rekan kerja."}</p>}
        <div className="tc-push"><PushToggle description="Aktifkan notifikasi pesan di perangkat ini." /></div>
      </section>

      <section className="tc-chat" aria-label={room ? `Percakapan ${titleOf(room)}` : "Percakapan"}>
        {!roomId ? <p className="tc-empty tc-pick">Pilih percakapan di sebelah kiri.</p> : (
          <>
            <header className="tc-head">
              <button type="button" className="tc-back" onClick={() => go(null)} aria-label="Kembali ke daftar percakapan"><Icon name="back" size={20} /></button>
              <div><h2>{room ? titleOf(room) : loaded ? "Percakapan" : "Memuat…"}</h2>{room && <small>{room.kind === "grup" ? `${members.length || "…"} anggota` : names.get(room.otherId ?? 0)?.title}</small>}</div>
              {room?.kind === "grup" && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDialog("info")}>Anggota</button>}
            </header>
            <div className="tc-log" ref={scroller} role="log" aria-live="polite" onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
              <div>
              {more && <button type="button" className="btn btn-ghost btn-sm tc-more" onClick={older}>Muat pesan lama</button>}
              {loaded !== roomId && <p className="tc-empty">Memuat pesan…</p>}
              {loaded === roomId && room && !messages.length && <p className="tc-empty">Belum ada pesan. Tulis yang pertama.</p>}
              {messages.map((m, i) => {
                const prev = messages[i - 1];
                const newDay = !prev || day(prev.at) !== day(m.at);
                const mine = m.userId === me.id;
                const head = newDay || prev.userId !== m.userId || m.at - prev.at > 600;
                const seen = mine ? members.filter((u) => u !== me.id && reads[u] >= m.id).length : 0;
                return (
                  <div key={m.id}>
                    {newDay && <p className="tc-day"><span>{HARI.format(m.at * 1000)}</span></p>}
                    <article className={`tc-msg${mine ? " is-mine" : ""}${head ? " is-head" : ""}`}>
                      {head && !mine && room?.kind === "grup" && <b className="tc-from">{nameOf(m.userId)}</b>}
                      <div className="tc-row">
                      <div className={`tc-bubble${m.deleted ? " is-gone" : ""}`}>
                        {m.deleted ? <p className="tc-text">Pesan dihapus</p> : <Body text={m.body} names={allNames} myName={nameOf(me.id)} />}
                        {m.files.map((f, n) => {
                          const url = `/internal/pesan/berkas/${m.id}/${n}`;
                          return /^image\//.test(f.type)
                            ? <a key={n} href={`${url}?lihat=1`} target="_blank" rel="noopener" className="tc-img"><img src={`${url}?lihat=1`} alt={f.name} loading="lazy" /></a>
                            : <a key={n} href={f.type === "application/pdf" ? `${url}?lihat=1` : url} target="_blank" rel="noopener" className="tc-card"><Icon name="doc" size={18} /><span><b>{f.name}</b><small>{size(f.size)}</small></span></a>;
                        })}
                      </div>
                      <footer className="tc-meta">
                        <time>{JAM.format(m.at * 1000)}</time>
                        {mine && !m.deleted && <button type="button" onClick={() => remove(m)}>Hapus</button>}
                        {m.id === lastMine && <span>{seen ? (room?.kind === "grup" ? `Dibaca ${seen} dari ${members.length - 1}` : "Dibaca") : "Terkirim"}</span>}
                      </footer>
                      </div>
                    </article>
                  </div>
                );
              })}
              </div>
            </div>
            {offline && <p className="tc-note" role="status">Sinyal terputus. Pesan baru dimuat lagi saat tersambung.</p>}
            {error && <p className="tc-note is-error" role="alert">{error}</p>}
            {room && (
              <form className="tc-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
                {files.length > 0 && <ul className="tc-files">{files.map((f, i) => <li key={i}><span>{f.name}</span><button type="button" disabled={sending} aria-label={`Batalkan ${f.name}`} onClick={() => { nonce.current = ""; setFiles(files.filter((_, x) => x !== i)); }}><Icon name="close" size={14} /></button></li>)}</ul>}
                {tags.length > 0 && (
                  <ul className="tc-tags" id="tc-tags" role="listbox" aria-label="Tandai orang">
                    {tags.map((n, i) => (
                      <li key={n} id={`tc-tag-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => e.preventDefault()} onClick={() => addTag(n)}>
                        <b>@{n}</b><small>{n === TAG_ALL ? "Semua anggota grup" : people.find((p) => p.name === n)?.title}</small>
                      </li>
                    ))}
                  </ul>
                )}
                <button type="button" className="tc-attach" aria-label="Lampirkan foto atau berkas" title="Lampirkan foto atau berkas" disabled={sending} onClick={() => picker.current?.click()}><Icon name="clip" size={20} /></button>
                <button type="button" className="tc-attach" aria-label="Bagikan dokumen" title="Bagikan uji tekan, invoice, form, PO, atau surat jalan" disabled={sending} onClick={() => setDialog("dokumen")}><Icon name="doc" size={20} /></button>
                <input ref={picker} type="file" multiple accept={ACCEPT} hidden onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
                <textarea
                  ref={box} aria-autocomplete="list" aria-controls={tags.length ? "tc-tags" : undefined} aria-activedescendant={tags.length ? `tc-tag-${at}` : undefined}
                  rows={Math.min(5, text.split("\n").length + (text.length > 60 ? 1 : 0))} maxLength={MAX_BODY} placeholder="Tulis pesan, @ untuk tag" aria-label="Tulis pesan" value={text} readOnly={sending}
                  onChange={(e) => { nonce.current = ""; active.current = Date.now(); setText(e.target.value); drafts.current[roomId] = e.target.value; setCaret(e.target.selectionStart); setPick(0); }}
                  onBlur={() => setCaret(null)}
                  onKeyDown={(e) => {
                    if (tags.length && !e.nativeEvent.isComposing) {
                      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setPick((at + (e.key === "ArrowDown" ? 1 : tags.length - 1)) % tags.length); return; }
                      if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") { e.preventDefault(); addTag(tags[at]); return; }
                      if (e.key === "Escape") { e.preventDefault(); setCaret(null); return; }
                    }
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !phone()) { e.preventDefault(); void send(); }
                  }}
                  onPaste={(e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); addFiles(f); } }}
                />
                <button type="submit" className="btn btn-blue tc-send" disabled={sending || (!text.trim() && !files.length)}><Icon name="send" size={18} /> <span>{sending ? "Mengirim…" : "Kirim"}</span></button>
              </form>
            )}
          </>
        )}
      </section>

      {dialog === "dokumen" && roomId && (
        <DocPicker onClose={() => setDialog(null)} onPick={(href) => { nonce.current = ""; const next = [text.trimEnd(), window.location.origin + href].filter(Boolean).join("\n"); setText(next); drafts.current[roomId] = next; setDialog(null); }} />
      )}
      {dialog && dialog !== "dokumen" && (
        <TeamDialog
          mode={dialog} me={me} people={people} room={dialog === "info" ? room : null} members={members}
          onClose={() => setDialog(null)}
          onDone={(id) => { setDialog(null); if (id !== roomId) go(id); void pull(); }}
        />
      )}
    </div>
  );
}
