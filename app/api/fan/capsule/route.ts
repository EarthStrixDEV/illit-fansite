import { withUser } from "@/lib/db/client";
import { capsuleOpenAt } from "@/lib/fan/capsule-open";
import { sealLetter } from "@/lib/fan/capsule-queries";
import { SealInput } from "@/lib/fan/capsule-schema";
import { fanErrorResponse } from "@/lib/fan/errors";
import { getFanUser } from "@/lib/fan/session";
import { getPublicSettings } from "@/lib/settings/public";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: NO_STORE });

/**
 * Seals a letter until the next debut anniversary at 00:00 KST. The open date is computed here from the debut date in
 * the settings and the server clock: the browser cannot choose it, and `open_at > now()` is enforced again by RLS.
 */
export async function POST(request: Request) {
  const user = await getFanUser();
  if (!user)
    return json(
      { error: "Sign in to seal a letter", code: "login_required" },
      401,
    );

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return json({ error: "Invalid request", code: "bad_request" }, 400);
  }
  const parsed = SealInput.safeParse(raw);
  if (!parsed.success) {
    return json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Check your letter and try again.",
        code: "bad_request",
      },
      400,
    );
  }

  try {
    const { fandom } = await getPublicSettings();
    const openAt = capsuleOpenAt(fandom.debut_date, new Date());
    // Store one line-break style (a CRLF counts as one character, like in the form).
    const letter = {
      ...parsed.data,
      body: parsed.data.body.replace(/\r\n?/g, "\n"),
    };
    await withUser(user.id, (db) => sealLetter(db, user.id, letter, openAt));
    return json({ ok: true, openAt: openAt.toISOString() });
  } catch (e) {
    const known = fanErrorResponse(e);
    if (known) return known;
    console.error(
      "seal capsule failed:",
      e instanceof Error ? e.message : "unknown error",
    );
    return json(
      {
        error: "Could not seal your letter. Nothing was saved.",
        code: "unavailable",
      },
      503,
    );
  }
}
