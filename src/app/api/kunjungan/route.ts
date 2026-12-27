import type { NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { today } from "@/lib/erp/util";
import { SESSION_COOKIE } from "@/lib/session";
import { isBot, parseHit } from "@/lib/siteStats";

const done = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } });

/** Terima hitungan dari VisitCounter. Selalu menjawab 204: gagal mencatat tidak boleh mengganggu pengunjung. */
export async function POST(req: NextRequest) {
  // Karyawan yang sedang masuk aplikasi, robot, dan kiriman dari situs lain tidak dihitung.
  if (req.cookies.has(SESSION_COOKIE) || isBot(req.headers.get("user-agent") ?? "")) return done();
  const origin = req.headers.get("origin");
  if (!origin || origin.replace(/^https?:\/\//, "") !== (req.headers.get("host") ?? "")) return done();
  try {
    const text = await req.text();
    const hit = text.length < 400 ? parseHit(JSON.parse(text)) : null;
    if (!hit) return done();
    const db = await getDb();
    const day = today();
    const { siteStats: t } = schema;
    await db.insert(t).values(hit.kinds.map((kind) => ({ day, kind, path: hit.path, source: hit.source, n: 1 })))
      .onConflictDoUpdate({ target: [t.day, t.kind, t.path, t.source], set: { n: sql`${t.n} + 1` } });
  } catch (e) {
    console.error("[kunjungan]", e);
  }
  return done();
}
