import { checkRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { guarded, notFound, reply } from "@/lib/fan/admin-http";
import { setMessageHidden } from "@/lib/fan/admin-queries";
import { hideSchema, messageIdSchema } from "@/lib/fan/admin-schema";
import { invalidBody } from "@/lib/members/admin-errors";

type Ctx = { params: Promise<{ id: string }> };

/**
 * PATCH /api/admin/fan/messages/[id] (JSON: isHidden) -> AdminMessage. Hides or shows one chat message.
 * The live chat is read per request and never cached, so no cache tag is revalidated.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = messageIdSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = hideSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidBody(body.error);

  return guarded(async () =>
    reply(
      await withUser(check.user.id, (db) =>
        setMessageHidden(db, id.data, body.data.isHidden),
      ),
    ),
  );
}
