// Imports the researched content (data/content/*.json) on the owner connection, as DRAFT rows.
// Usage: npm run db:import  (reads DATABASE_URL from .env.local). Safe to rerun: every importer upserts by natural key
// and never changes the status of a row an editor already published.
// Wrapped in main(): the package is CommonJS, where tsx rejects top-level await.
import { adminDb } from "../lib/db/client";
import { runContentImport } from "./content/run";

async function main() {
  const results = await runContentImport(adminDb());
  for (const [name, r] of Object.entries(results)) {
    console.log(`${name}: ${r.created} created, ${r.updated} updated`);
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
