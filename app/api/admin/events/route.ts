import { checkRole } from "@/lib/auth";
import { eventTags, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { invalidBody } from "@/lib/members/admin-errors";
import { createEvent, listEvents } from "@/lib/schedule/admin-queries";
import { createEventSchema } from "@/lib/schedule/admin-schema";
import { failureResponse, writeFailure } from "@/lib/schedule/admin-http";
import type { AdminEventList } from "@/lib/schedule/admin-view";

/** GET /api/admin/events -> { items: AdminEvent[] }, newest first, each with its show dates and phase */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const items = await withUser(check.user.id, (db) => listEvents(db));
  return Response.json({ items } satisfies AdminEventList);
}

/**
 * POST /api/admin/events (JSON: title, eventType, city, venue, showDates ["YYYY-MM-DD", ...], startTime "HH:mm"
 * (or `timeUnknown: true` instead of a start time), timezone, sourceUrl, optional country, ticketUrl, posterId,
 * isCancelled, status) -> 201 AdminEvent.
 * 400 when a show time does not exist in the zone or the poster is gone; 409 when publishing without a source.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = createEventSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  let event;
  try {
    event = await withUser(check.user.id, (db) => createEvent(db, body.data));
  } catch (e) {
    const failure = writeFailure(e);
    if (failure) return failureResponse(failure);
    throw e;
  }

  revalidate(eventTags());
  return Response.json(event, { status: 201 });
}
