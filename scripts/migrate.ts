// Applies drizzle/*.sql in filename order on the owner connection. Each file runs once, in its own transaction.
// Usage: npm run db:migrate  (reads DATABASE_URL_UNPOOLED from .env.local)
// Wrapped in main(): the package is CommonJS, where tsx rejects top-level await.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED;
  if (!url) throw new Error("DATABASE_URL_UNPOOLED is not set");

  const dir = path.join(process.cwd(), "drizzle");
  const files = (await readdir(dir))
    .filter((f) => /^\d{4}_.+\.sql$/.test(f))
    .sort();

  const pool = new Pool({ connectionString: url });
  const client = await pool.connect();
  try {
    await client.query(
      "create table if not exists _migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const done = new Set(
      (await client.query("select name from _migrations")).rows.map(
        (r) => r.name,
      ),
    );
    for (const file of files) {
      if (done.has(file)) continue;
      const body = await readFile(path.join(dir, file), "utf8");
      await client.query("begin");
      try {
        await client.query(body);
        await client.query("insert into _migrations (name) values ($1)", [
          file,
        ]);
        await client.query("commit");
        console.log(`applied ${file}`);
      } catch (e) {
        await client.query("rollback");
        throw new Error(
          `${file} failed: ${e instanceof Error ? e.message : e}`,
        );
      }
    }
    console.log("migrations up to date");
  } finally {
    client.release();
    await pool.end();
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
