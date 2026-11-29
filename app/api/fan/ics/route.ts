import { z } from "zod";
import { withUser } from "@/lib/db/client";
import { buildIcs, type IcsEvent } from "@/lib/fan/ics";
import { googleCalendarUrl, noticeTitle } from "@/lib/fan/notice-core";
import { gateFan, json } from "@/lib/fan/notice-http";
import { getJob } from "@/lib/fan/notice-queries";

export const dynamic = "force-dynamic";

const query = z.object({
  job: z.string().min(1).max(64),
  i: z.union([z.literal("all"), z.string().regex(/^\d{1,3}$/)]),
  format: z.enum(["ics", "google"]).default("ics"),
});

const DESCRIPTION =
  "From the unofficial ILLIT fan site. Read by AI from a notice image: check the original notice.";

/**
 * GET /api/fan/ics?job=<id>&i=<index|all>: events of the signed-in fan's own notice reading as a calendar file.
 * `&format=google` redirects to a Google Calendar "add event" template link instead (one event only).
 */
export async function GET(req: Request) {
  const gate = await gateFan(req, { checkOrigin: false });
  if (!gate.ok) return gate.res;
  const parsed = query.safeParse(
    Object.fromEntries(new URL(req.url).searchParams),
  );
  if (!parsed.success) return json(400, { error: "job and i are required" });
  const { job: jobId, i, format } = parsed.data;
  const userId = gate.user.id;

  let job;
  try {
    job = await withUser(userId, (db) => getJob(db, userId, jobId));
  } catch (e) {
    console.error("ics: job lookup failed", e);
    return json(500, { error: "Something went wrong. Try again." });
  }
  if (!job || job.state !== "done") return json(404, { error: "not found" });

  const timed = (job.items ?? []).flatMap((item, index) =>
    item.starts_at
      ? [{ index, title: noticeTitle(item), startsAt: item.starts_at }]
      : [],
  );
  const picked =
    i === "all" ? timed : timed.filter((t) => t.index === Number(i));
  if (picked.length === 0)
    return json(404, { error: "That event has no time to add to a calendar." });

  if (format === "google") {
    if (picked.length !== 1)
      return json(400, {
        error: "Google Calendar links take one event at a time.",
      });
    return Response.redirect(
      googleCalendarUrl(picked[0].title, picked[0].startsAt),
      302,
    );
  }

  const events: IcsEvent[] = picked.map((t) => ({
    uid: `${job.id}-${t.index}`,
    title: t.title,
    startsAt: new Date(t.startsAt),
    description: DESCRIPTION,
  }));
  return new Response(buildIcs(events), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="illit-${
        picked.length === 1 ? `event-${picked[0].index + 1}` : "events"
      }.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
