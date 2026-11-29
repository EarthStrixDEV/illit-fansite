// Shared bits of the /api/fan/notice and /api/fan/ics routes.
import type { CurrentUser } from "@/lib/auth";
import { getFanUser } from "./session";

export const json = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Browsers send Origin on cross-site POSTs; a different host is refused, so the session cookie alone cannot be
 * used from another site. A request with no Origin header (curl, same-site navigation) passes.
 */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(req.url).host;
  } catch {
    return false;
  }
}

export type Gate =
  { ok: true; user: CurrentUser } | { ok: false; res: Response };

/** Same origin, then a signed-in, non-banned fan. A server with no auth config counts as signed out. */
export async function gateFan(
  req: Request,
  { checkOrigin = true }: { checkOrigin?: boolean } = {},
): Promise<Gate> {
  if (checkOrigin && !sameOrigin(req))
    return { ok: false, res: json(403, { error: "bad_origin" }) };
  const user = await getFanUser();
  return user
    ? { ok: true, user }
    : { ok: false, res: json(401, { error: "Sign in to read notices." }) };
}
