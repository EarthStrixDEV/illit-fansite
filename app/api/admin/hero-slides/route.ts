import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { badRequest, conflict } from "@/lib/hero/admin-http";
import { createSlide, listSlides } from "@/lib/hero/admin-queries";
import { createSlideSchema } from "@/lib/hero/admin-schema";
import { MAX_SLIDES, type AdminSlideList } from "@/lib/hero/admin-view";
import { invalidBody } from "@/lib/members/admin-errors";

/** GET /api/admin/hero-slides -> { items: AdminSlide[] } in carousel order, drafts and expired slides included */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const items = await withUser(check.user.id, (db) => listSlides(db));
  return Response.json({ items } satisfies AdminSlideList);
}

/**
 * POST /api/admin/hero-slides (JSON: imageId, optional headline, subline, ctaLabel + ctaUrl together, showFrom,
 * showUntil as ISO instants, status) -> 201 AdminSlide at the end of the carousel.
 * 400 when the image is gone, is not an image, has no license, or (when publishing) has no alt text;
 * 409 when the carousel already has the maximum number of slides.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = createSlideSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  const result = await withUser(check.user.id, (db) =>
    createSlide(db, body.data),
  );
  if (result.status === "invalid") return badRequest(result.error);
  if (result.status === "full")
    return conflict(
      `The carousel can have at most ${MAX_SLIDES} slides. Delete one first.`,
    );

  revalidate([TAG.home]);
  return Response.json(result.slide, { status: 201 });
}
