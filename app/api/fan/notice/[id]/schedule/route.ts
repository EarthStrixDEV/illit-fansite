import { z } from "zod";
import { withUser } from "@/lib/db/client";
import { fanErrorResponse } from "@/lib/fan/errors";
import { gateFan, json } from "@/lib/fan/notice-http";
import { getJob, sendToSchedule } from "@/lib/fan/notice-queries";
import { hasRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

const body = z.object({
  indexes: z.array(z.number().int().min(0).max(100)).max(100).optional(),
});

/**
 * POST /api/fan/notice/[id]/schedule { indexes? }: editors and admins only. Inserts DRAFT rows into `events`; they
 * go through the normal admin review before /schedule shows them. RLS lets only editors write events, so a forged
 * call from a fan fails twice (here and in the database).
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const gate = await gateFan(req);
  if (!gate.ok) return gate.res;
  if (!hasRole(gate.user, "editor"))
    return json(403, { error: "Only editors can send events to /schedule." });
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json(400, { error: "Invalid request." });

  const { id } = await ctx.params;
  const userId = gate.user.id;
  try {
    const result = await withUser(userId, async (db) => {
      const job = await getJob(db, userId, id);
      if (!job || job.state !== "done") return null;
      return sendToSchedule(db, job, parsed.data.indexes);
    });
    if (!result) return json(404, { error: "Read a notice first." });
    return json(200, result);
  } catch (e) {
    const known = fanErrorResponse(e);
    if (known) return known;
    console.error("notice: send to schedule failed", e);
    return json(500, { error: "Couldn't send to /schedule. Try again." });
  }
}
