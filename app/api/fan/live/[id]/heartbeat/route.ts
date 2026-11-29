import { NextResponse } from "next/server";
import { z } from "zod";
import { withUser } from "@/lib/db/client";
import { createLimiter, isAnonId } from "@/lib/fan/live-core";
import {
  failure,
  noStore,
  rejectForeignPost,
  roomIdOf,
  sessionUserId,
  type RouteCtx,
} from "@/lib/fan/live-http";
import { heartbeat } from "@/lib/fan/live-queries";

export const dynamic = "force-dynamic";

const body = z.object({ anonId: z.string().refine(isAnonId).optional() });
// Clients beat every 20 s; one write per 5 s per identity is plenty (best effort: per server instance).
const limiter = createLimiter(1, 5_000);

/** POST /api/fan/live/[id]/heartbeat: presence upsert. Signed-in fans by user id, guests by `anonId` (localStorage). */
export async function POST(req: Request, ctx: RouteCtx) {
  const bad = rejectForeignPost(req);
  if (bad) return bad;
  const roomId = await roomIdOf(ctx);
  if (typeof roomId !== "string") return roomId;

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: "bad_request" },
      { status: 400, headers: noStore },
    );

  const userId = await sessionUserId();
  const anonId = userId === null ? (parsed.data.anonId ?? null) : null;
  if (userId === null && anonId === null)
    return NextResponse.json(
      { error: "anon_id_required" },
      { status: 400, headers: noStore },
    );

  if (!limiter.allow(`${roomId}:${userId ?? anonId}`, Date.now()))
    return NextResponse.json(
      { error: "too_fast" },
      { status: 429, headers: noStore },
    );
  try {
    const online = await withUser(userId, (db) =>
      heartbeat(db, userId, roomId, anonId),
    );
    return NextResponse.json({ online }, { headers: noStore });
  } catch (e) {
    return failure(e);
  }
}
