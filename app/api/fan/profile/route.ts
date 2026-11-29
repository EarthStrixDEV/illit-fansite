import { withUser } from "@/lib/db/client";
import { fanErrorResponse } from "@/lib/fan/errors";
import { profileBody } from "@/lib/fan/hub-schema";
import { saveFanProfile } from "@/lib/fan/hub-queries";
import type { ProfileErrorCode } from "@/lib/fan/hub-types";
import { dayNumberSince } from "@/lib/fan/hub-view";
import { getFanUser } from "@/lib/fan/session";

export const dynamic = "force-dynamic";

// The answer depends on who is signed in, so it is never cached.
const NO_STORE = { "Cache-Control": "no-store" };

function fail(status: number, code: ProfileErrorCode, error: string) {
  return Response.json({ error, code }, { status, headers: NO_STORE });
}

/**
 * Saves the signed-in fan's nickname, bias and era. Send only what changed; the first save must include a nickname.
 * Guests keep their bias and era in the browser and never call this.
 */
export async function PUT(request: Request) {
  try {
    const user = await getFanUser();
    if (!user)
      return fail(401, "login_required", "Sign in to save your profile");

    let json: unknown = null;
    try {
      json = await request.json();
    } catch {
      // not JSON: falls through to the validation error below
    }
    const parsed = profileBody.safeParse(json);
    if (!parsed.success) {
      return fail(
        400,
        "bad_request",
        parsed.error.issues[0]?.message ?? "Invalid request",
      );
    }

    const result = await withUser(user.id, (db) =>
      saveFanProfile(db, user.id, parsed.data),
    );
    if (!result.ok) {
      const message = {
        nickname_required: "Pick a nickname first",
        unknown_member: "That member is not available",
        unknown_album: "That release is not available",
      }[result.code];
      return fail(422, result.code, message);
    }
    const { nickname, theme, joinedAt } = result.profile;
    return Response.json(
      {
        profile: { nickname, theme, day: dayNumberSince(joinedAt, Date.now()) },
      },
      { headers: NO_STORE },
    );
  } catch (e) {
    const known = fanErrorResponse(e);
    if (known) return known;
    console.error(
      "fan profile save failed:",
      e instanceof Error ? e.message : "unknown error",
    );
    return fail(
      503,
      "unavailable",
      "Your profile could not be saved right now",
    );
  }
}
