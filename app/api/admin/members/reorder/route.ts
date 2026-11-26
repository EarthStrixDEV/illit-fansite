import { checkRole } from "@/lib/auth";
import { memberTags, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { invalidBody } from "@/lib/members/admin-errors";
import { reorderMembers } from "@/lib/members/admin-queries";
import { reorderSchema } from "@/lib/members/admin-schema";

/**
 * PUT /api/admin/members/reorder (JSON: { ids }, every member id in the new order) -> { ok: true }.
 * 409 when `ids` is not exactly the current set of members (someone added or deleted one meanwhile).
 */
export async function PUT(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = reorderSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidBody(body.error);

  const result = await withUser(check.user.id, (db) =>
    reorderMembers(db, body.data.ids),
  );
  if (result.status === "mismatch")
    return Response.json(
      { error: "The member list changed. Reload the page and try again." },
      { status: 409 },
    );

  // The list page and the home strip show the order; member pages do not.
  revalidate(memberTags());
  return Response.json({ ok: true });
}
