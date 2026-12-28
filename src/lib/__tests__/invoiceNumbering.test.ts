import { drizzle } from "drizzle-orm/sqlite-proxy";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { assertNumberFree, nextInvoiceHint, nextInvoiceNumber } from "@/lib/erp/invoiceNumbering";
import type { DB } from "@/lib/erp/server";
import { firstFreeNumber, invoiceNumber } from "@/lib/erp/salesInvoice";

const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
const env: { KIRIM?: unknown } = {};
vi.mock("server-only", () => ({}));
vi.mock("@/db", async (load) => ({ ...(await load<object>()), getEnv: async () => env }));

const rows = (...n: [number, string][]) => n.map(([seq, number]) => ({ seq, number }));
const make = (seq: number) => invoiceNumber(seq, "ib");

describe("nomor invoice berikutnya (web + app kirim)", () => {
  it("melanjutkan nomor tertinggi di kedua aplikasi", () => {
    expect(firstFreeNumber(rows([1368, "IN-IB-0001368"], [1392, "IN-IB-0001392"]), 1256, make)).toEqual({ seq: 1393, number: "IN-IB-0001393" });
  });
  it("melewati nomor yang diketik manual (seq 0)", () => {
    expect(firstFreeNumber(rows([1392, "IN-IB-0001392"], [0, "in-ib-0001393"], [0, "IN-IB-0001394"]), 1256, make).number).toBe("IN-IB-0001395");
  });
  it("mulai setelah nomor manual terakhir bila masih kosong", () => {
    expect(firstFreeNumber([], 1256, make).number).toBe("IN-IB-0001257");
  });
});

describe("membaca nomor di kedua database", () => {
  type Arg = string | number | null;
  let web: InstanceType<typeof DatabaseSync>, kirim: InstanceType<typeof DatabaseSync>, db: DB;
  beforeEach(() => {
    web = new DatabaseSync(":memory:");
    kirim = new DatabaseSync(":memory:");
    web.exec("create table ops_sales_invoices (id text, seq int, number text); insert into ops_sales_invoices values ('kirim_9', 1368, 'IN-IB-0001368'), ('w1', 0, 'IN-IB-0001393')");
    kirim.exec("create table invoices (id integer, seq int, number text, customerName text); insert into invoices values (9, 1368, 'IN-IB-0001368', 'A'), (10, 1392, 'IN-IB-0001392', 'Bapak B'), (11, 149, 'IN-EIB-0000149', 'C')");
    env.KIRIM = { prepare: (q: string) => ({ bind: (...a: Arg[]) => ({ all: async () => ({ results: kirim.prepare(q).all(...a) }) }) }) };
    db = drizzle(async (q, params, method) => {
      const found = web.prepare(q).all(...(params as Arg[])).map((r) => Object.values(r as object));
      return { rows: method === "get" ? (found[0] as unknown[]) : found };
    }) as unknown as DB;
    // sqlite-proxy mengembalikan baris berupa array; D1 berupa objek.
    const raw = (q: Parameters<DB["all"]>[0]) => { const { sql: text, params } = (db as unknown as { dialect: { sqlToQuery: (x: unknown) => { sql: string; params: unknown[] } } }).dialect.sqlToQuery(q); return web.prepare(text).all(...(params as Arg[])); };
    db.all = (async (q: Parameters<DB["all"]>[0]) => raw(q)) as unknown as DB["all"];
    db.get = (async (q: Parameters<DB["all"]>[0]) => raw(q)[0]) as unknown as DB["get"];
  });

  it("IB & angkutan: setelah nomor tertinggi, nomor manual dilewati", async () => {
    expect(await nextInvoiceNumber(db, "ib")).toEqual({ seq: 1394, number: "IN-IB-0001394" });
    expect((await nextInvoiceNumber(db, "eib")).number).toBe("IN-EIB-0000150");
  });
  it("nomor ketikan yang dipakai app kirim ditolak, salinannya sendiri boleh", async () => {
    await expect(assertNumberFree(db, "IN-IB-0001392", "")).rejects.toThrow("Bapak B");
    await expect(assertNumberFree(db, "IN-IB-0001393", "")).rejects.toThrow("invoice lain");
    await expect(assertNumberFree(db, "IN-IB-0001368", "kirim_9")).resolves.toBeUndefined();
    await expect(assertNumberFree(db, "IN-IB-0001500", "")).resolves.toBeUndefined();
  });
  it("app kirim tidak terbaca: simpan ditolak, formulir tetap terbuka", async () => {
    kirim.exec("drop table invoices");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(nextInvoiceNumber(db, "ib")).rejects.toThrow("tidak terbaca");
    expect(await nextInvoiceHint(db, "ib")).toBe("ditentukan saat disimpan");
  });
});
