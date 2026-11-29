import type { SealInput } from "@/lib/fan/capsule-schema";

export type SealResult =
  | { ok: true; openAt: string }
  | { ok: false; error: string; loginRequired?: boolean };

export type SealFn = (input: SealInput) => Promise<SealResult>;

export const SEAL_FAILED =
  "Couldn’t seal your letter. Nothing was saved, please try again.";

/** POST /api/fan/capsule. Never throws: a network failure or an odd answer is a message the form can show. */
export const sealViaApi: SealFn = async (input) => {
  try {
    const res = await fetch("/api/fan/capsule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data: unknown = await res.json().catch(() => null);
    const body = (data ?? {}) as {
      ok?: unknown;
      openAt?: unknown;
      error?: unknown;
    };
    if (res.ok && body.ok === true && typeof body.openAt === "string")
      return { ok: true, openAt: body.openAt };
    return {
      ok: false,
      error:
        typeof body.error === "string" && body.error ? body.error : SEAL_FAILED,
      loginRequired: res.status === 401,
    };
  } catch {
    return { ok: false, error: SEAL_FAILED };
  }
};
