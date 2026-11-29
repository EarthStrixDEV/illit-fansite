import { json, gateFan } from "@/lib/fan/notice-http";
import { readNotice } from "@/lib/fan/notice-read";

export const dynamic = "force-dynamic";
// The vision call can take a while on a busy model.
export const maxDuration = 60;

/**
 * POST /api/fan/notice/[id]/read: queued or failed -> reading -> done or failed.
 * Answers 200 with `{ state, items | error }` once the job was claimed (a failed read is a normal outcome, not a
 * server error); 404, 409 or 503 when it never started.
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const gate = await gateFan(req);
  if (!gate.ok) return gate.res;
  const { id } = await ctx.params;
  try {
    const out = await readNotice(gate.user.id, id);
    const { status, ...body } = out;
    return json(status, body);
  } catch (e) {
    console.error("notice: read route failed", e);
    return json(500, { error: "Something went wrong. Try again." });
  }
}
