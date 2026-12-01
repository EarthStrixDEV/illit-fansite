// Publishes the reviewed, imported content. Usage: npm run db:publish  (reads DATABASE_URL from .env.local)
// Run `npm run db:import` first. Wrapped in main(): the package is CommonJS, where tsx rejects top-level await.
import { adminDb } from "../lib/db/client";
import { publishReviewed } from "./content/publish";

async function main() {
  const r = await publishReviewed(adminDb());
  console.log(
    `published: ${r.members} members, ${r.albums} releases, ${r.events} events (${r.heldEvents} held back as draft), ${r.pages} page, ${r.photos} photos`,
  );
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
