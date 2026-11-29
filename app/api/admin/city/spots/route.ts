import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { createSpot, listSpots } from "@/lib/city/admin-queries";
import { createSpotSchema } from "@/lib/city/admin-schema";
import { MAX_SPOTS, type AdminSpotList } from "@/lib/city/admin-view";
import { withUser } from "@/lib/db/client";
import { badRequest, conflict } from "@/lib/hero/admin-http";
import { invalidBody } from "@/lib/members/admin-errors";

/**
 * GET /api/admin/city/spots -> { items: AdminSpot[], options } with every spot (drafts included) by name, and the
 * lists the editor's pickers need: members, events, posts (drafts included) and licensed .glb models.
 */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const list = await withUser(check.user.id, (db) => listSpots(db));
  return Response.json(list satisfies AdminSpotList);
}

/**
 * POST /api/admin/city/spots (JSON: name, posX, posY, optional description, posZ, scale, colorHex, modelId,
 * linkType + linkId or linkUrl, status) -> 201 AdminSpot.
 * 400 when a value is out of range, a published spot has a link type without a valid target, the model is gone,
 * not a .glb or unlicensed, or the link target does not exist; 409 when the city already has the maximum spots.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = createSpotSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  const result = await withUser(check.user.id, (db) =>
    createSpot(db, body.data),
  );
  if (result.status === "invalid") return badRequest(result.error);
  if (result.status === "full")
    return conflict(
      `The city can have at most ${MAX_SPOTS} spots. Delete one first.`,
    );

  revalidate([TAG.city, TAG.home]);
  return Response.json(result.spot, { status: 201 });
}
