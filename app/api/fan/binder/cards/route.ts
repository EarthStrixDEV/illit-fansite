import { withUser } from "@/lib/db/client";
import { SetCardInput } from "@/lib/fan/binder-logic";
import {
  fail,
  fanApiUser,
  json,
  readJson,
  writeFailure,
} from "@/lib/fan/binder-http";
import { setCardState } from "@/lib/fan/binder-queries";

export const dynamic = "force-dynamic";

/**
 * PUT /api/fan/binder/cards  { photocardId, state: "missing" | "have" | "want" } -> { ok: true }
 * Sets one slot of the signed-in fan's binder (`missing` deletes the row). 404 when the card is not published.
 * A card that becomes `have` is logged once as fan activity (inside the same transaction).
 */
export async function PUT(request: Request) {
  const auth = await fanApiUser();
  if (!auth.ok) return auth.response;

  const body = SetCardInput.safeParse(await readJson(request));
  if (!body.success) return fail(400, "Invalid request", "bad_request");

  try {
    const saved = await withUser(auth.user.id, (db) =>
      setCardState(db, auth.user.id, body.data.photocardId, body.data.state),
    );
    if (!saved) return fail(404, "That card is not available", "not_found");
    return json({ ok: true });
  } catch (e) {
    return writeFailure("binder set card failed:", e);
  }
}
