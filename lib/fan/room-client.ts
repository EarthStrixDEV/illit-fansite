// Browser side of "my room": the one call that saves a place / remove. Kept apart from the component so the optimistic
// flow can be tested with a fake `fetch`.
import type { Placement } from "./room-rules";

export type SaveResult = { ok: true } | { ok: false; message: string };

const FALLBACK = "Your room could not be saved. Try again in a moment.";

/** Saves one change. Never throws: a network failure or a refusal comes back as `{ ok: false, message }`. */
export async function saveItemPlacement(
  itemId: string,
  change: { placed: boolean; placement: Placement | null },
  doFetch: typeof fetch = fetch,
): Promise<SaveResult> {
  try {
    const res = await doFetch("/api/fan/room", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        itemId,
        placed: change.placed,
        // Removing sends no spot: the server keeps the stored one.
        ...(change.placed && change.placement
          ? { placement: change.placement }
          : {}),
      }),
    });
    if (res.ok) return { ok: true };
    const data = (await res.json().catch(() => null)) as {
      error?: unknown;
    } | null;
    return {
      ok: false,
      message: typeof data?.error === "string" ? data.error : FALLBACK,
    };
  } catch {
    return { ok: false, message: FALLBACK };
  }
}
