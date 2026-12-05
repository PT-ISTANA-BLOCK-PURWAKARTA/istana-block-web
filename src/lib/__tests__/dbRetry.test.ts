import { describe, expect, it } from "vitest";
import { isReadOnlySql, isTransientD1Error, retryingD1, withRetry } from "@/db/retry";

const lost = () => new Error("Network connection lost.");

describe("coba ulang D1", () => {
  it("mengenali perintah baca saja", () => {
    expect(isReadOnlySql("select * from users")).toBe(true);
    expect(isReadOnlySql("  WITH x as (select 1) select * from x")).toBe(true);
    expect(isReadOnlySql("pragma table_info(users)")).toBe(true);
    expect(isReadOnlySql("update mail_messages set read_at = 1")).toBe(false);
    expect(isReadOnlySql("insert into users values (1)")).toBe(false);
    expect(isReadOnlySql("with x as (select 1) delete from users")).toBe(false);
    expect(isReadOnlySql("select 'update' as kata")).toBe(true);
  });

  it("mengenali gangguan koneksi sesaat", () => {
    expect(isTransientD1Error(lost())).toBe(true);
    expect(isTransientD1Error(new Error("D1_ERROR: no such table: x"))).toBe(false);
  });

  it("baca diulang sampai berhasil, tulis tidak diulang", async () => {
    let n = 0;
    await expect(withRetry("select 1", async () => { n++; if (n < 3) throw lost(); return "ok"; })).resolves.toBe("ok");
    expect(n).toBe(3);
    let w = 0;
    await expect(withRetry("update t set a = 1", async () => { w++; throw lost(); })).rejects.toThrow("Network connection lost");
    expect(w).toBe(1);
    let e = 0;
    await expect(withRetry("select 1", async () => { e++; throw new Error("no such column"); })).rejects.toThrow("no such column");
    expect(e).toBe(1);
  });

  it("membungkus prepare/bind dan meneruskan batch ke statement asli", async () => {
    let calls = 0;
    const raw = { tag: "asli", bind: () => raw, all: async () => { calls++; if (calls === 1) throw lost(); return { results: [1] }; } };
    const fake = { prepare: () => raw, batch: async (s: unknown[]) => s } as unknown as D1Database;
    const db = retryingD1(fake);
    const stmt = db.prepare("select ?").bind(1);
    await expect(stmt.all()).resolves.toEqual({ results: [1] });
    expect(calls).toBe(2);
    await expect(db.batch([db.prepare("select 1")])).resolves.toEqual([raw]);
  });
});
