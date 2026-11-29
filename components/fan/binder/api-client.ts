import type {
  ActionResult,
  BinderApi,
  TradePanelData,
} from "@/lib/fan/binder-logic";

const NETWORK = "Could not reach the server. Try again.";

/** One call to a /api/fan route. A network failure or an unreadable answer is a result, not a throw. */
async function call<T>(
  path: string,
  init?: { method: "PUT" | "POST" | "PATCH"; body: unknown },
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(path, {
      method: init?.method ?? "GET",
      cache: "no-store",
      headers: init ? { "content-type": "application/json" } : undefined,
      body: init ? JSON.stringify(init.body) : undefined,
    });
    const json: unknown = await res.json().catch(() => null);
    if (res.ok) return { ok: true, data: json as T };
    const error =
      json && typeof json === "object" && "error" in json
        ? String((json as { error: unknown }).error)
        : "Something went wrong. Try again.";
    return { ok: false, error };
  } catch {
    return { ok: false, error: NETWORK };
  }
}

const toAction = (
  r: { ok: true; data: unknown } | { ok: false; error: string },
): ActionResult => (r.ok ? { ok: true } : r);

/** The real calls, for /fan/binder. */
export const binderApi: BinderApi = {
  setCard: async (photocardId, state) =>
    toAction(
      await call("/api/fan/binder/cards", {
        method: "PUT",
        body: { photocardId, state },
      }),
    ),
  loadTrades: (albumId) =>
    call<TradePanelData>(
      albumId
        ? `/api/fan/trades?album=${encodeURIComponent(albumId)}`
        : "/api/fan/trades",
    ),
  requestTrade: async (t) =>
    toAction(await call("/api/fan/trades", { method: "POST", body: t })),
  tradeCommand: async (id, c) =>
    toAction(
      await call(`/api/fan/trades/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: c,
      }),
    ),
};
