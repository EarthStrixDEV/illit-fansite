// Seeds the DB on the owner connection. Usage: npm run db:seed  (reads DATABASE_URL from .env.local)
import { adminDb } from "../lib/db/client";
import { seed } from "./seed-core";

const added = await seed(adminDb());
console.log(
  `seeded ${added.members} members and ${added.albums} albums; existing rows and settings kept`,
);
process.exit(0);
