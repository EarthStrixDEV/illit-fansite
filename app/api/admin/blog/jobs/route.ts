import { checkRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { listQueue, listRuns } from "@/lib/blog/admin-queries";

/**
 * GET /api/admin/blog/jobs -> { queue: QueueItem[], runs: RunRow[] }. The queue holds jobs that have a draft
 * (with the post, the model output and the facts it was given); the run log lists every recent job, failed ones too.
 */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const out = await withUser(check.user.id, async (db) => ({
    queue: await listQueue(db),
    runs: await listRuns(db),
  }));
  return Response.json(out);
}
