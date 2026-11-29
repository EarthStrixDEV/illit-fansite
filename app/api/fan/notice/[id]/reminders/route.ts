import { z } from "zod";
import { withUser } from "@/lib/db/client";
import { fanErrorResponse } from "@/lib/fan/errors";
import { REMINDER_KINDS } from "@/lib/fan/notice-core";
import { gateFan, json } from "@/lib/fan/notice-http";
import { setReminders } from "@/lib/fan/notice-queries";

export const dynamic = "force-dynamic";

const body = z.object({ kind: z.enum(REMINDER_KINDS), on: z.boolean() });

/**
 * POST /api/fan/notice/[id]/reminders { kind, on }: switch one reminder kind on or off for every timed event of
 * the job. Rows land in `event_reminders`; nothing sends them yet (there is no notification channel in this repo).
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const gate = await gateFan(req);
  if (!gate.ok) return gate.res;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json(400, { error: "Invalid reminder." });
  const { id } = await ctx.params;
  const { kind, on } = parsed.data;
  try {
    const count = await withUser(gate.user.id, (db) =>
      setReminders(db, gate.user.id, id, kind, on, Date.now()),
    );
    if (count === null) return json(404, { error: "Read a notice first." });
    return json(200, { kind, on: on && count > 0, count });
  } catch (e) {
    const known = fanErrorResponse(e);
    if (known) return known;
    console.error("notice: reminders failed", e);
    return json(500, { error: "Couldn't save the reminder. Try again." });
  }
}
