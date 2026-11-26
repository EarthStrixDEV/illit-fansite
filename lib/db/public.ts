import { unstable_cache } from "next/cache";
import { withUser, type Db } from "./client";

/**
 * True while `next build` runs without database credentials (a CI or local build with no secrets).
 * Production builds on Vercel always have them.
 */
const buildHasNoDatabase = () =>
  process.env.NEXT_PHASE === "phase-production-build" &&
  !process.env.DATABASE_URL_APP;

/**
 * Cached guest read for a public page. The result is tagged, so a CMS save that revalidates
 * one of `tags` makes the next request read fresh data.
 *
 * Runs as a guest (`withUser(null)`), so RLS only returns published rows.
 * `read` must return JSON-safe data: the cache stores JSON, so a Date comes back as a string.
 * In a build with no database it returns `empty` instead of failing; that page is never deployed.
 */
export function cachedRead<A extends unknown[], T>(
  name: string,
  tags: string[] | ((...args: A) => string[]),
  read: (db: Db, ...args: A) => Promise<T>,
  empty: T,
): (...args: A) => Promise<T> {
  return async (...args: A) => {
    if (buildHasNoDatabase()) return empty;
    const cached = unstable_cache(
      () => withUser(null, (db) => read(db, ...args)),
      [name, ...args.map(String)],
      {
        tags: typeof tags === "function" ? tags(...args) : tags,
      },
    );
    return cached();
  };
}
