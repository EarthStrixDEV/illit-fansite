import { z } from "zod";
import { requireCronSecret } from "@/lib/cron";
import { adminDb } from "@/lib/db/client";
import { currentWrappedYear, WRAPPED_FIRST_YEAR } from "@/lib/fan/wrapped";
import { buildWrapped } from "@/lib/fan/wrapped-build";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Schedule (vercel.json): "0 0 1 12 *" = Dec 1, 00:00 UTC. Safe to call again (upsert). Each call renders what is still
// missing within ~4 minutes and answers how many are `remaining`, so a second call finishes a big fandom; `?year=`
// rebuilds or resumes another year. Fans are not notified: the site has no notification channel yet.
const Query = z.object({
  year: z.coerce.number().int().min(WRAPPED_FIRST_YEAR).max(2100).optional(),
});

export async function GET(req: Request) {
  const denied = requireCronSecret(req);
  if (denied) return denied;

  const q = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success)
    return Response.json(
      { error: `year must be an integer from ${WRAPPED_FIRST_YEAR}` },
      { status: 400 },
    );

  try {
    const year = q.data.year ?? currentWrappedYear();
    return Response.json(await buildWrapped(adminDb(), year));
  } catch (e) {
    console.error("build-wrapped failed", e);
    return Response.json({ error: "build failed" }, { status: 500 });
  }
}
