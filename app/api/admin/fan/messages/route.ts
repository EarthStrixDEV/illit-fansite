import { checkRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { badRequest } from "@/lib/fan/admin-http";
import { listMessages } from "@/lib/fan/admin-queries";
import { messagesQuerySchema } from "@/lib/fan/admin-schema";
import type { AdminMessageList } from "@/lib/fan/admin-view";

/**
 * GET /api/admin/fan/messages?roomId=&before=&limit= -> { items, more }: the newest chat messages of a room, hidden
 * ones included, newest first. `before` is a message id: send the last id you have to get the older page.
 */
export async function GET(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const query = messagesQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!query.success) return badRequest("Choose a live room");

  const { roomId, ...paging } = query.data;
  const list = await withUser(check.user.id, (db) =>
    listMessages(db, roomId, paging),
  );
  return Response.json(list satisfies AdminMessageList);
}
