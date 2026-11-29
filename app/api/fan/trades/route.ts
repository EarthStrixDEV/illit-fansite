import { z } from "zod";
import { withUser } from "@/lib/db/client";
import { RequestTradeInput } from "@/lib/fan/binder-logic";
import {
  fail,
  fanApiUser,
  json,
  readJson,
  writeFailure,
} from "@/lib/fan/binder-http";
import {
  getMyTrades,
  getTradeMatches,
  sendTradeRequest,
} from "@/lib/fan/binder-queries";

export const dynamic = "force-dynamic";

const album = z.guid().nullable();

/**
 * GET /api/fan/trades?album=<id> -> { matches, trades }
 * The viewer's top 3 trade matches (both cards inside `album` when given) and their own trades. Used to refresh
 * the trade panel after a request or a lifecycle step.
 */
export async function GET(request: Request) {
  const auth = await fanApiUser();
  if (!auth.ok) return auth.response;

  const albumId = album.safeParse(
    new URL(request.url).searchParams.get("album"),
  );
  if (!albumId.success) return fail(400, "Invalid request", "bad_request");

  try {
    const data = await withUser(auth.user.id, async (db) => ({
      matches: await getTradeMatches(db, albumId.data, 3),
      trades: await getMyTrades(db, auth.user.id),
    }));
    return json(data);
  } catch (e) {
    return writeFailure("trades load failed:", e);
  }
}

/**
 * POST /api/fan/trades  { partnerId, giveCardId, getCardId } -> 201 { ok: true, id }
 * Creates a `pending` request, only when the database says the two fans really match on exactly these cards
 * (`app.can_trade`). 409 when the match is gone (or the request is already open). No payments, ever.
 */
export async function POST(request: Request) {
  const auth = await fanApiUser();
  if (!auth.ok) return auth.response;

  const body = RequestTradeInput.safeParse(await readJson(request));
  if (!body.success) return fail(400, "Invalid request", "bad_request");

  try {
    const sent = await withUser(auth.user.id, (db) =>
      sendTradeRequest(db, auth.user.id, body.data),
    );
    if (!sent.ok)
      return fail(409, "This match is no longer available.", "conflict");
    return json({ ok: true, id: sent.id }, 201);
  } catch (e) {
    return writeFailure("trade request failed:", e);
  }
}
