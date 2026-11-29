import { and, eq } from "drizzle-orm";
import { withUser } from "@/lib/db/client";
import { wrappedSnapshots } from "@/lib/db/schema";
import { WrappedData } from "./wrapped";

/**
 * The fan's own Wrapped for `year`, or null when the cron has not built it (or the row does not parse).
 * Runs as the fan through withUser(): RLS (`own_read`) means another fan's row is never visible.
 */
export async function getWrappedSnapshot(
  userId: string,
  year: number,
): Promise<WrappedData | null> {
  const rows = await withUser(userId, (db) =>
    db
      .select({ data: wrappedSnapshots.data })
      .from(wrappedSnapshots)
      .where(
        and(
          eq(wrappedSnapshots.userId, userId),
          eq(wrappedSnapshots.year, year),
        ),
      ),
  );
  if (!rows[0]) return null;
  const parsed = WrappedData.safeParse(rows[0].data);
  if (!parsed.success) {
    console.error(
      "fan wrapped: snapshot does not match the expected shape",
      parsed.error.issues.slice(0, 3),
    );
    return null;
  }
  return parsed.data;
}
