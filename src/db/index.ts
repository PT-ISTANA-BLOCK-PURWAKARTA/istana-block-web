import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle } from "drizzle-orm/d1";
import { retryingD1 } from "./retry";
import * as schema from "./schema";

export async function getEnv(): Promise<CloudflareEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env as CloudflareEnv;
}

export async function getDb() {
  const env = await getEnv();
  return drizzle(retryingD1(env.DB), { schema });
}

export { schema };
