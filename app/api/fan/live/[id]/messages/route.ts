import { NextResponse } from "next/server";
import { z } from "zod";
import { withUser } from "@/lib/db/client";
import { MAX_MESSAGE_LEN } from "@/lib/fan/live-core";
import {
  failure,
  noStore,
  rejectForeignPost,
  roomIdOf,
  sessionUserId,
  type RouteCtx,
} from "@/lib/fan/live-http";
import { postMessage } from "@/lib/fan/live-queries";
import { enforce, RULES } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const body = z.object({ body: z.string().trim().min(1).max(MAX_MESSAGE_LEN) });

/**
 * POST /api/fan/live/[id]/messages { body } -> { message }. Signed-in only.
 * 429 { error: "slow_mode", slowModeSec } when the slow-mode trigger refuses; 403 when the room is closed or the
 * account is banned.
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

  const limited = await enforce(req, userId, RULES.liveMessage);
  if (limited) return limited;

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: "bad_request" },
      { status: 400, headers: noStore },
    );

  try {
    const message = await withUser(userId, (db) =>
      postMessage(db, userId, roomId, parsed.data.body),
    );
    return NextResponse.json({ message }, { status: 201, headers: noStore });
  } catch (e) {
    return failure(e);
  }
}
