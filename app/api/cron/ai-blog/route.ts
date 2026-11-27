import { AiError, aiModel, generateStructured } from "@/lib/ai";
import { requireCronSecret } from "@/lib/cron";
import { adminDb } from "@/lib/db/client";
import { requireEnv } from "@/lib/env";
import { AiDraftSchema } from "@/lib/blog/ai-output";
import { AiConfigError, runAiBlog } from "@/lib/blog/ai-run";

export const dynamic = "force-dynamic";
// The model call is the slow part; a 300-word draft finishes well inside this.
export const maxDuration = 120;

/**
 * GET /api/cron/ai-blog: Vercel Cron, daily at 02:00 UTC (09:00 in Thailand).
 * A bad secret or a server that cannot call the model answers an error status; every other outcome,
 * including a failed run, answers 200 with the status so Vercel does not retry noisily.
 * A draft is not public, so nothing is revalidated here: the approve action does that on publish.
 */
export async function GET(request: Request) {
  const denied = requireCronSecret(request);
  if (denied) return denied;

  try {
    const result = await runAiBlog({
      db: adminDb(),
      now: () => new Date(),
      resolveModel: () => {
        requireEnv("AI_API_KEY");
        return aiModel();
      },
      generate: ({ system, prompt }) =>
        generateStructured({
          system,
          prompt,
          schema: AiDraftSchema,
          maxTokens: 4000,
        }),
    });
    return Response.json(result);
  } catch (e) {
    if (e instanceof AiConfigError || e instanceof AiError) {
      return Response.json({ error: e.message }, { status: 500 });
    }
    throw e;
  }
}
