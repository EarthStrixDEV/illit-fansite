import { withUser } from "@/lib/db/client";
import { TradeCommandInput, TradeIdInput } from "@/lib/fan/binder-logic";
import {
  fail,
  fanApiUser,
  json,
  readJson,
  writeFailure,
} from "@/lib/fan/binder-http";
import { updateTrade } from "@/lib/fan/binder-queries";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * PATCH /api/fan/trades/[id]  one of
 *   { kind: "accept" } | { kind: "cancel" } | { kind: "ship", trackingNo } | { kind: "receive" } | { kind: "rate", rating: 1..5 }
 * -> { ok: true }. The database trigger `app.trade_state_guard` decides who may do what: 403 not allowed for this
 * person, 422 illegal step, 409 when the trade is not in the state the step needs (refresh and look again).
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await fanApiUser();
  if (!auth.ok) return auth.response;

  const id = TradeIdInput.safeParse((await params).id);
  if (!id.success) return fail(404, "Trade not found", "not_found");
  const command = TradeCommandInput.safeParse(await readJson(request));
  if (!command.success) {
    const first = command.error.issues[0]?.message;
    return fail(
      400,
      first && first.startsWith("Enter") ? first : "Invalid request",
      "bad_request",
    );
  }

  try {
    const done = await withUser(auth.user.id, (db) =>
      updateTrade(db, auth.user.id, id.data, command.data),
    );
    if (!done.ok)
      return fail(
        409,
        "This trade changed. Refresh and try again.",
        "conflict",
      );
    return json({ ok: true });
  } catch (e) {
    return writeFailure("trade update failed:", e);
  }
}
