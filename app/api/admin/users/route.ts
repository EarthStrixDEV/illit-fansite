import { checkRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { invalidBody } from "@/lib/members/admin-errors";
import { listUsers } from "@/lib/users/admin-queries";
import { searchSchema } from "@/lib/users/admin-schema";
import { USERS_LIMIT, type AdminUserList } from "@/lib/users/admin-view";

/**
 * GET /api/admin/users?q= -> { items: AdminUser[], truncated, limit }: users whose display name or id contains `q`,
 * newest first, at most 200 (`truncated` is true when more match). Admin only.
 */
export async function GET(request: Request) {
  const check = await checkRole("admin");
  if (!check.ok) return check.response;

  const q = searchSchema.safeParse(
    new URL(request.url).searchParams.get("q") ?? "",
  );
  if (!q.success) return invalidBody(q.error);

  const list = await withUser(check.user.id, (db) =>
    listUsers(db, { q: q.data, limit: USERS_LIMIT }),
  );
  return Response.json(list satisfies AdminUserList);
}
