import { z } from "zod";
import { checkRole } from "@/lib/auth";
import { isKnownTag, revalidate } from "@/lib/cache";

const bodySchema = z.object({
  tags: z.array(z.string().refine(isKnownTag, "Unknown tag")).min(1).max(20),
});

/** POST /api/revalidate { tags: string[] }: editors and admins expire page caches after a CMS save. */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json(
      { error: "Invalid body", issues: body.error.issues },
      { status: 400 },
    );
  }

  revalidate(body.data.tags);
  return Response.json({ revalidated: [...new Set(body.data.tags)] });
}
