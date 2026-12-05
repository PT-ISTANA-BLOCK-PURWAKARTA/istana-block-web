// Coba ulang pembacaan D1 saat koneksi internal Cloudflare putus sesaat ("Network connection lost.").
// Hanya perintah baca (SELECT / WITH / PRAGMA) yang diulang: perintah tulis bisa saja sudah dijalankan
// sebelum koneksinya putus, jadi tidak diulang agar data tidak tercatat dua kali.

const TRANSIENT = /network connection lost|connection (was )?reset|internal error in d1|d1 db storage operation exceeded timeout|socket hang up|fetch failed/i;
const READ_ONLY = /^\s*(?:--[^\n]*\n\s*)*(select|with|pragma)\b/i;

export const isTransientD1Error = (e: unknown) => TRANSIENT.test(e instanceof Error ? `${e.message} ${(e as { cause?: unknown }).cause ?? ""}` : String(e));
export const isReadOnlySql = (sql: string) => READ_ONLY.test(sql) && !/\b(insert|update|delete|replace|create|drop|alter)\b/i.test(sql.replace(/'[^']*'/g, ""));

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function withRetry<T>(sql: string, run: () => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await run();
    } catch (e) {
      if (i >= attempts || !isReadOnlySql(sql) || !isTransientD1Error(e)) throw e;
      await wait(60 * i);
    }
  }
}

const RAW = Symbol("rawStatement");
type Stmt = D1PreparedStatement & { [RAW]?: D1PreparedStatement };

function wrapStatement(stmt: D1PreparedStatement, sql: string): D1PreparedStatement {
  const wrapped = {
    [RAW]: stmt,
    bind: (...values: unknown[]) => wrapStatement(stmt.bind(...values), sql),
    first: (col?: string) => withRetry(sql, () => (col === undefined ? stmt.first() : stmt.first(col))),
    run: () => withRetry(sql, () => stmt.run()),
    all: () => withRetry(sql, () => stmt.all()),
    raw: (opts?: { columnNames?: boolean }) => withRetry(sql, () => (opts ? stmt.raw(opts as { columnNames: true }) : stmt.raw())),
  };
  return wrapped as unknown as D1PreparedStatement;
}

/** D1 yang perintah bacanya diulang otomatis saat gangguan koneksi sesaat. batch() tidak diulang. */
export function retryingD1(db: D1Database): D1Database {
  return new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === "prepare") return (sql: string) => wrapStatement(target.prepare(sql), sql);
      if (prop === "batch") return (stmts: Stmt[]) => target.batch(stmts.map((s) => s[RAW] ?? s));
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
