import { checkRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { invalidBody } from "@/lib/members/admin-errors";
import { setBanned, setRole } from "@/lib/users/admin-queries";
import { patchUserSchema, userIdSchema } from "@/lib/users/admin-schema";

type Ctx = { params: Promise<{ id: string }> };

/**
 * PATCH /api/admin/users/[id] (JSON: { role: "admin" | "editor" | "fan" } or { banned: boolean }, one change per
 * request) -> AdminUser. Admin only. 404 for an unknown user; 409 with the database's message when it would leave
 * the site without an active admin.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("admin");
  if (!check.ok) return check.response;

  const id = userIdSchema.safeParse((await params).id);
  if (!id.success)
    return Response.json({ error: "Not found" }, { status: 404 });

  const body = patchUserSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  const result = await withUser(check.user.id, (db) =>
    body.data.role !== undefined
      ? setRole(db, id.data, body.data.role)
      : setBanned(db, id.data, body.data.banned === true),
  );

  switch (result.status) {
    case "ok":
      return Response.json(result.user);
    case "not_found":
      return Response.json({ error: "Not found" }, { status: 404 });
    case "forbidden":
      return Response.json({ error: "Forbidden" }, { status: 403 });
    case "conflict":
      return Response.json({ error: result.message }, { status: 409 });
  }
}
