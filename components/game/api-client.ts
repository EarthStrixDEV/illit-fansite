import type {
  AnswerResult,
  ApiResult,
  GameApi,
  GameErrorCode,
  LeaderboardResponse,
  RoundResponse,
  ScoreResult,
} from "@/lib/game/public-types";

/** One call to an /api/game route. A network failure or an unreadable answer is a result, not a throw. */
async function call<T>(
  path: string,
  init?: { method: "POST"; body: unknown },
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method: init?.method ?? "GET",
      cache: "no-store",
      headers: init ? { "content-type": "application/json" } : undefined,
      body: init ? JSON.stringify(init.body) : undefined,
    });
    const json: unknown = await res.json().catch(() => null);
    if (res.ok) return { ok: true, data: json as T };
    const code =
      json && typeof json === "object" && "code" in json
        ? ((json as { code: GameErrorCode }).code ?? null)
        : null;
    return { ok: false, status: res.status, code };
  } catch {
    return { ok: false, status: 0, code: "network" };
  }
}

/** The real calls, for the /game page. */
export const gameApi: GameApi = {
  round: () => call<RoundResponse>("/api/game/round"),
  answer: (token, index, choice) =>
    call<AnswerResult>("/api/game/answer", {
      method: "POST",
      body: { token, index, choice },
    }),
  score: (token, choices) =>
    call<ScoreResult>("/api/game/score", {
      method: "POST",
      body: { token, choices },
    }),
  leaderboard: () => call<LeaderboardResponse>("/api/game/leaderboard"),
};
