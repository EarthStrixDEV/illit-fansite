import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { fanErrorResponse } from "@/lib/fan/errors";
import { setItemPlaced } from "@/lib/fan/room-queries";
import { Placement } from "@/lib/fan/room-rules";

export const dynamic = "force-dynamic";

const json = (status: number, code: string, error: string) =>
  Response.json({ error, code }, { status });

// Placing needs a spot inside the room; removing sends none (the stored spot is kept, so placing again returns there).
const body = z
  .object({
    itemId: z.uuid(),
    placed: z.boolean(),
    placement: Placement.optional(),
  })
  .refine((b) => !b.placed || b.placement !== undefined, {
    message: "A placed item needs a placement",
    path: ["placement"],
  });

/**
 * Places an unlocked item in the signed-in fan's room, or puts it back in the inventory. Only the fan's own rows can
 * change (RLS) and only `placed` / `placement` (column grant); an item the fan has not unlocked is a 404.
 */
export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return json(401, "login_required", "Sign in first");
    if (user.isBanned) return json(403, "not_allowed", "Not allowed");

    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return json(400, "bad_request", "Invalid request");
    }
    const parsed = body.safeParse(raw);
    if (!parsed.success) return json(400, "bad_request", "Invalid request");
    const { itemId, placed, placement } = parsed.data;

    const saved = await withUser(user.id, (db) =>
      setItemPlaced(db, user.id, itemId, placed, placement ?? null),
    );
    if (!saved) return json(404, "not_unlocked", "That item is not unlocked");
    return Response.json({ ok: true, itemId, placed });
  } catch (e) {
    const known = fanErrorResponse(e);
    if (known) return known;
    console.error("fan room save failed:", e);
    return json(503, "unavailable", "Your room could not be saved right now");
  }
}
