import { NextResponse } from "next/server";
import { withUser } from "@/lib/db/client";
import {
  failure,
  noStore,
  rejectForeignPost,
  roomIdOf,
  sessionUserId,
  type RouteCtx,
} from "@/lib/fan/live-http";
import { logAttendance } from "@/lib/fan/live-queries";

export const dynamic = "force-dynamic";

/**
 * POST /api/fan/live/[id]/attend -> { logged }. "I was here": each client calls it once when its clock hits zero.
 * The server checks again that the countdown really reached zero and the room is open, then
 * `logFanActivity(db, "live_attend", countdownId)` writes it (idempotent per user, countdown and Thai day).
 * `logged: false` means too early or the room is closed.
 */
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

  try {
    const logged = await withUser(userId, (db) => logAttendance(db, roomId));
    return NextResponse.json({ logged }, { headers: noStore });
  } catch (e) {
    return failure(e);
  }
}
