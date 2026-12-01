import { checkRole } from "@/lib/auth";
import { eventTags, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { invalidBody } from "@/lib/members/admin-errors";
import {
  deleteEvent,
  getEvent,
  updateEvent,
} from "@/lib/schedule/admin-queries";
import { idSchema, patchEventSchema } from "@/lib/schedule/admin-schema";
import {
  failureResponse,
  notFound,
  writeFailure,
} from "@/lib/schedule/admin-http";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/admin/events/[id] -> AdminEvent */
export async function GET(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const event = await withUser(check.user.id, (db) => getEvent(db, id.data));
  return event ? Response.json(event) : notFound();
}

/**
 * PATCH /api/admin/events/[id] (JSON: any event field; showDates, startTime (or `timeUnknown: true`) and timezone
 * are sent together and replace every show; a start time clears `timeUnknown`) -> AdminEvent. 400 when a show time does not exist in the zone or the poster is gone;
 * 409 when publishing without a source link.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = patchEventSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  let result;
  try {
    result = await withUser(check.user.id, (db) =>
      updateEvent(db, id.data, body.data),
    );
  } catch (e) {
    const failure = writeFailure(e);
    if (failure) return failureResponse(failure);
    throw e;
  }
  if (result.status === "not_found") return notFound();

  revalidate(eventTags());
  return Response.json(result.event);
}

/** DELETE /api/admin/events/[id] -> { deleted: true }. 409 while the event is published (archive it first). */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  let result;
  try {
    result = await withUser(check.user.id, (db) => deleteEvent(db, id.data));
  } catch (e) {
    const failure = writeFailure(e);
    if (failure) return failureResponse(failure);
    throw e;
  }
  if (result.status === "not_found") return notFound();
  if (result.status === "published")
    return Response.json(
      { error: "Archive this event before deleting it." },
      { status: 409 },
    );

  revalidate(eventTags());
  return Response.json({ deleted: true });
}
