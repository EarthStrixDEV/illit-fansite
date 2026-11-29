import { NextResponse } from "next/server";
import { withUser } from "@/lib/db/client";
import { CHEERS_PER_SEC, createLimiter } from "@/lib/fan/live-core";
import {
  failure,
  noStore,
  rejectForeignPost,
  roomIdOf,
  sessionUserId,
  type RouteCtx,
} from "@/lib/fan/live-http";
import { cheer } from "@/lib/fan/live-queries";

export const dynamic = "force-dynamic";

// 5 cheers per second per user, in memory (per server instance, best effort: the database function still gates the room
// and the ban).
const limiter = createLimiter(CHEERS_PER_SEC, 1_000);

/** POST /api/fan/live/[id]/cheer -> { cheers }. Adds one cheer through app.cheer(). Signed-in only; 403 when the room is not open. */
export async function POST(req: Request, ctx: RouteCtx) {
  const bad = rejectForeignPost(req);
  if (bad) return bad;
  const roomId = await roomIdOf(ctx);
  if (typeof roomId !== "string") return roomId;

  const userId = await sessionUserId();
  if (userId === null)
    return NextResponse.json(
      { error: "sign_in" },
      { status: 401, headers: noStore },
    );
  if (!limiter.allow(userId, Date.now()))
    return NextResponse.json(
      { error: "too_fast" },
      { status: 429, headers: noStore },
    );

  try {
    const cheers = await withUser(userId, (db) => cheer(db, roomId));
    return NextResponse.json({ cheers }, { headers: noStore });
  } catch (e) {
    return failure(e);
  }
}
