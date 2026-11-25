import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

export type Db = NeonDatabase<typeof schema>;

neonConfig.webSocketConstructor = ws;

let appPool: Pool | undefined;
let ownerPool: Pool | undefined;

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/**
 * Runs `fn` in one transaction on the `site_app` role with `app.user_id` set,
 * so RLS sees the caller. Guests pass `null`. Every request-time query goes through here.
 */
export async function withUser<T>(
  userId: string | null,
  fn: (db: Db) => Promise<T>,
): Promise<T> {
  appPool ??= new Pool({ connectionString: need("DATABASE_URL_APP") });
  const client = await appPool.connect();
  try {
    await client.query("begin");
    await client.query("select set_config('app.user_id', $1, true)", [
      userId ?? "",
    ]);
    const out = await fn(drizzle(client, { schema }));
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}

/** Owner connection: bypasses RLS. Crons, migrations and the seed only. Never import into a client component. */
export function adminDb(): Db {
  ownerPool ??= new Pool({ connectionString: need("DATABASE_URL") });
  return drizzle(ownerPool, { schema });
}
