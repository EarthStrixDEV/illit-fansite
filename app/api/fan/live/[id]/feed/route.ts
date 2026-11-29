import { NextResponse } from "next/server";
import { z } from "zod";
import { withUser } from "@/lib/db/client";
import {
  failure,
  noStore,
  roomIdOf,
  sessionUserId,
  type RouteCtx,
} from "@/lib/fan/live-http";
import { getFeed } from "@/lib/fan/live-queries";

export const dynamic = "force-dynamic";

const query = z.object({
  after: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
});

/**
 * GET /api/fan/live/[id]/feed?after=<lastId>: new chat messages, the cheer total, the online count and the server's
 * clock. Guests get counts only (RLS hides the chat): `canRead` is false and `messages` is empty.
 */
export async function GET(req: Request, ctx: RouteCtx) {
  const roomId = await roomIdOf(ctx);
  if (typeof roomId !== "string") return roomId;

  const q = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success)
    return NextResponse.json(
      { error: "bad_request" },
      { status: 400, headers: noStore },
    );

  try {
    const userId = await sessionUserId();
    const feed = await withUser(userId, (db) =>
      getFeed(db, userId, roomId, q.data.after ?? null),
    );
    if (!feed)
      return NextResponse.json(
        { error: "not_found" },
        { status: 404, headers: noStore },
      );
    return NextResponse.json(feed, { headers: noStore });
  } catch (e) {
    return failure(e);
  }
}
