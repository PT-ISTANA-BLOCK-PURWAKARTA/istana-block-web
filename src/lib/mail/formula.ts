// Penghitung rumus sederhana untuk pratinjau Excel (26/12/2026): dipakai hanya bila berkas tidak menyimpan hasil rumus.
// Tanpa eval. Rumus / fungsi yang tidak dikenal melempar galat, dan pemanggil menampilkan rumusnya apa adanya.

export type Value = number | string | boolean | null;
/** Baca nilai sel (r, c mulai 0); sheet null = lembar tempat rumus berada. */
export type Lookup = (sheet: string | null, r: number, c: number) => Value;
type Arg = Value | Value[][];

const TOKEN = /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|"((?:[^"]|"")*)"|((?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!)?(\$?[A-Za-z]{1,3}\$?\d+)(?![\w(.])(?::(\$?[A-Za-z]{1,3}\$?\d+)(?![\w(.]))?|([A-Za-z][A-Za-z0-9.]*)|(<>|<=|>=|[-+*/^&=<>%(),;]))/y;
type Tok = { k: "num" | "str" | "ref" | "name" | "op"; v: string; sheet?: string | null; to?: string };

function tokens(src: string): Tok[] {
  const out: Tok[] = [];
  const s = src.trim();
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < s.length) {
    const m = TOKEN.exec(s);
    if (!m) throw new Error("rumus tidak dikenal");
    if (m[1] != null) out.push({ k: "num", v: m[1] });
    else if (m[2] != null) out.push({ k: "str", v: m[2].replace(/""/g, '"') });
    else if (m[4] != null) out.push({ k: "ref", v: m[4], to: m[5], sheet: m[3] ? m[3].slice(0, -1).replace(/^'|'$/g, "").replace(/''/g, "'") : null });
    else if (m[6] != null) out.push({ k: "name", v: m[6].toUpperCase() });
    else out.push({ k: "op", v: m[7] });
  }
  return out;
}

const at = (a: string) => {
  const m = /^([A-Z]+)(\d+)$/.exec(a.replace(/\$/g, "").toUpperCase())!;
  return { r: Number(m[2]) - 1, c: [...m[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 };
};
const one = (a: Arg): Value => { if (Array.isArray(a)) throw new Error("rentang tidak pada tempatnya"); return a; };
const num = (a: Arg): number => {
  const v = one(a);
  if (v == null) return 0;
  const n = typeof v === "string" ? (v.trim() === "" ? NaN : Number(v)) : Number(v);
  if (!Number.isFinite(n)) throw new Error("#VALUE!");
  return n;
};
const text = (a: Arg) => { const v = one(a); return v == null ? "" : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v); };
const truthy = (a: Arg) => { const v = one(a); if (typeof v === "string") throw new Error("#VALUE!"); return Boolean(v); };
const cells = (a: Arg): Value[] => (Array.isArray(a) ? a.flat() : [a]);
/** Angka untuk SUM dkk.: di dalam rentang, teks & kosong dilewati seperti Excel. */
const nums = (args: Arg[]) => args.flatMap((a) => (Array.isArray(a) ? a.flat().filter((v): v is number => typeof v === "number") : [num(a)]));

function compare(op: string, a: Value, b: Value): boolean {
  const rank = (v: Value) => (typeof v === "string" ? 1 : typeof v === "boolean" ? 2 : 0);
  if (a == null) a = typeof b === "string" ? "" : typeof b === "boolean" ? false : 0;
  if (b == null) b = typeof a === "string" ? "" : typeof a === "boolean" ? false : 0;
  let d: number;
  if (rank(a) !== rank(b)) d = rank(a) - rank(b);
  else if (typeof a === "string") { const x = a.toLowerCase(), y = String(b).toLowerCase(); d = x < y ? -1 : x > y ? 1 : 0; }
  else d = Number(a) - Number(b);
  return op === "=" ? d === 0 : op === "<>" ? d !== 0 : op === "<" ? d < 0 : op === ">" ? d > 0 : op === "<=" ? d <= 0 : d >= 0;
}

/** Syarat SUMIF / COUNTIF: 5, ">10", "Lunas", "Paving*". */
function criterion(raw: Value): (v: Value) => boolean {
  if (typeof raw !== "string") return (v) => v === (raw ?? 0);
  const m = /^(<>|<=|>=|=|<|>)?([\s\S]*)$/.exec(raw)!;
  const op = m[1] ?? "=", rhs = m[2];
  if (rhs === "") return (v) => (v == null || v === "") === (op === "=");
  const n = Number(rhs);
  if (Number.isFinite(n)) return (v) => (typeof v === "number" ? compare(op, v, n) : op === "<>");
  if (op !== "=" && op !== "<>") return (v) => typeof v === "string" && compare(op, v, rhs);
  const re = new RegExp(`^${rhs.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[\\s\\S]*").replace(/\?/g, "[\\s\\S]")}$`, "i");
  return (v) => (typeof v === "string" && re.test(v)) === (op === "=");
}
function matching(pairs: Arg[]): boolean[] {
  let ok: boolean[] | null = null;
  for (let i = 0; i < pairs.length; i += 2) {
    const list = cells(pairs[i]), test = criterion(one(pairs[i + 1]));
    if (ok && ok.length !== list.length) throw new Error("#VALUE!");
    ok = list.map((v, k) => (ok ? ok[k] : true) && test(v));
  }
  return ok ?? [];
}
const sumWhere = (values: Arg, ok: boolean[]) => {
  const list = cells(values);
  if (list.length !== ok.length) throw new Error("#VALUE!");
  return list.reduce<number>((t, v, i) => t + (ok[i] && typeof v === "number" ? v : 0), 0);
};
const round = (x: number, d: number, how: (n: number) => number) => {
  const p = 10 ** d;
  return (Math.sign(x) * how(Number((Math.abs(x) * p).toPrecision(15)))) / p;
};
const pick = (list: number[], f: (...n: number[]) => number) => (list.length ? list.reduce((a, b) => f(a, b)) : 0);

const FN: Record<string, (a: Arg[]) => Value> = {
  SUM: (a) => nums(a).reduce((x, y) => x + y, 0),
  AVERAGE: (a) => { const n = nums(a); if (!n.length) throw new Error("#DIV/0!"); return n.reduce((x, y) => x + y, 0) / n.length; },
  MIN: (a) => pick(nums(a), Math.min),
  MAX: (a) => pick(nums(a), Math.max),
  COUNT: (a) => a.flatMap(cells).filter((v) => typeof v === "number").length,
  COUNTA: (a) => a.flatMap(cells).filter((v) => v != null).length,
  PRODUCT: (a) => nums(a).reduce((x, y) => x * y, 1),
  ABS: (a) => Math.abs(num(a[0])),
  ROUND: (a) => round(num(a[0]), num(a[1] ?? 0), Math.round),
  ROUNDUP: (a) => round(num(a[0]), num(a[1] ?? 0), Math.ceil),
  ROUNDDOWN: (a) => round(num(a[0]), num(a[1] ?? 0), Math.floor),
  INT: (a) => Math.floor(num(a[0])),
  AND: (a) => a.every(truthy),
  OR: (a) => a.some(truthy),
  NOT: (a) => !truthy(a[0]),
  SUMIF: (a) => sumWhere(a[2] ?? a[0], matching([a[0], a[1]])),
  COUNTIF: (a) => matching([a[0], a[1]]).filter(Boolean).length,
  SUMIFS: (a) => sumWhere(a[0], matching(a.slice(1))),
  COUNTIFS: (a) => matching(a).filter(Boolean).length,
};

export function evaluate(formula: string, lookup: Lookup): Value {
  const t = tokens(formula);
  let i = 0;
  const isOp = (...v: string[]) => t[i]?.k === "op" && v.includes(t[i].v);
  const need = (v: string) => { if (!isOp(v)) throw new Error("rumus tidak lengkap"); i++; };
  // Setiap simpul ditunda (thunk) supaya IF / IFERROR tidak menghitung cabang yang tidak dipakai.
  type Node = () => Arg;
  const binary = (next: () => Node, ops: string[], f: (op: string, a: Arg, b: Arg) => Value) => (): Node => {
    let left = next();
    while (isOp(...ops)) { const op = t[i++].v, a = left, b = next(); left = () => f(op, a(), b()); }
    return left;
  };
  const primary = (): Node => {
    const k = t[i++];
    if (!k) throw new Error("rumus tidak lengkap");
    if (k.k === "num") return () => Number(k.v);
    if (k.k === "str") return () => k.v;
    if (k.k === "ref") {
      const a = at(k.v), sheet = k.sheet ?? null;
      if (!k.to) return () => lookup(sheet, a.r, a.c);
      const b = at(k.to), r1 = Math.min(a.r, b.r), c1 = Math.min(a.c, b.c), nr = Math.abs(a.r - b.r) + 1, nc = Math.abs(a.c - b.c) + 1;
      if (nr * nc > 200_000) throw new Error("rentang terlalu besar");
      return () => Array.from({ length: nr }, (_, r) => Array.from({ length: nc }, (_, c) => lookup(sheet, r1 + r, c1 + c)));
    }
    if (k.k === "name") {
      if (k.v === "TRUE" || k.v === "FALSE") { if (isOp("(")) { i++; need(")"); } return () => k.v === "TRUE"; }
      need("(");
      const args: Node[] = [];
      if (!isOp(")")) { args.push(expr()); while (isOp(",", ";")) { i++; args.push(expr()); } }
      need(")");
      if (k.v === "IF") return () => (truthy(args[0]()) ? args[1]() : args[2] ? args[2]() : false);
      if (k.v === "IFERROR") return () => { try { return args[0](); } catch (e) { if (e instanceof Error && e.message.startsWith("#")) return args[1](); throw e; } };
      const fn = Object.hasOwn(FN, k.v) ? FN[k.v] : null;
      if (!fn) throw new Error(`fungsi ${k.v} belum didukung`);
      return () => fn(args.map((a) => a()));
    }
    if (k.v === "(") { const e = expr(); need(")"); return e; }
    throw new Error("rumus tidak dikenal");
  };
  const percent = (): Node => { let n = primary(); while (isOp("%")) { i++; const a = n; n = () => num(a()) / 100; } return n; };
  const unary = (): Node => {
    if (isOp("-")) { i++; const a = unary(); return () => -num(a()); }
    if (isOp("+")) { i++; return unary(); }
    return percent();
  };
  const power = binary(unary, ["^"], (_, a, b) => num(num(a) ** num(b)));
  const product = binary(power, ["*", "/"], (op, a, b) => { if (op === "*") return num(a) * num(b); if (num(b) === 0) throw new Error("#DIV/0!"); return num(a) / num(b); });
  const sum = binary(product, ["+", "-"], (op, a, b) => (op === "+" ? num(a) + num(b) : num(a) - num(b)));
  const concat = binary(sum, ["&"], (_, a, b) => text(a) + text(b));
  const comparison = binary(concat, ["=", "<>", "<", ">", "<=", ">="], (op, a, b) => compare(op, one(a), one(b)));
  function expr(): Node { return comparison(); }
  const root = expr();
  if (i !== t.length) throw new Error("rumus tidak dikenal");
  return one(root());
}
