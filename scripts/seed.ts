// Seeds the DB on the owner connection. Usage: npm run db:seed  (reads DATABASE_URL from .env.local)
// Wrapped in main(): the package is CommonJS, where tsx rejects top-level await.
import { adminDb } from "../lib/db/client";
import { seed } from "./seed-core";

async function main() {
  const added = await seed(adminDb());
  console.log(
    `seeded ${added.members} members and ${added.albums} albums; existing rows and settings kept`,
  );
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
