import { getEnv } from "@/db";

export const dynamic = "force-dynamic";

/** Penanda versi yang sedang tayang (berganti tiap deploy). Tanpa database, jadi ringan. */
export async function GET() {
  const env = await getEnv();
  return Response.json({ v: env.CF_VERSION_METADATA?.id ?? "lokal" }, { headers: { "cache-control": "no-store" } });
}
