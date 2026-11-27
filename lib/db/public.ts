import { unstable_cache } from "next/cache";
import { withUser, type Db } from "./client";

/**
 * True when there is no database to read and that is expected: a `next build` without secrets (CI, local),
 * or `next dev` before a Neon branch is set up. A production server with no credentials is NOT covered:
 * it must fail loudly instead of serving empty pages.
 */
const noDatabaseExpected = () =>
  !process.env.DATABASE_URL_APP &&
  (process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.NODE_ENV !== "production");

/**
 * Cached guest read for a public page. The result is tagged, so a CMS save that revalidates
 * one of `tags` makes the next request read fresh data.
 *
 * Runs as a guest (`withUser(null)`), so RLS only returns published rows.
 * `read` must return JSON-safe data: the cache stores JSON, so a Date comes back as a string.
 * With no database where that is expected (see above) it returns `empty` instead of failing, so every
 * public page still renders in local dev and in an env-less build.
 *
 * `options.revalidate` (seconds) also expires the entry by time. Use it for reads whose result changes
 * with the clock and not with a save, such as a post scheduled for later (`published_at <= now()`).
 */
export function cachedRead<A extends unknown[], T>(
  name: string,
  tags: string[] | ((...args: A) => string[]),
  read: (db: Db, ...args: A) => Promise<T>,
  empty: T,
  options: { revalidate?: number } = {},
): (...args: A) => Promise<T> {
  return async (...args: A) => {
    if (noDatabaseExpected()) return empty;
    const cached = unstable_cache(
      () => withUser(null, (db) => read(db, ...args)),
      [name, ...args.map(String)],
      {
        tags: typeof tags === "function" ? tags(...args) : tags,
        revalidate: options.revalidate,
      },
    );
    return cached();
  };
}
