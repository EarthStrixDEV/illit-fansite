import type { LeaderboardRow, PublicQuestion } from "./types";

/** What the /api/game routes answer. Shared by the routes, the page's client code and the dev preview. */

export type RoundResponse =
  | {
      status: "ok";
      token: string;
      season: string;
      signedIn: boolean;
      questions: PublicQuestion[];
    }
  | { status: "not_enough" };

export type AnswerResult = {
  correct: boolean;
  correctIndex: number;
  explanation: string | null;
  sourceUrl: string | null;
};

export type ScoreResult = {
  score: number;
  correct: number;
  total: number;
  best: number;
};

export type LeaderboardResponse = {
  season: string;
  rows: LeaderboardRow[];
  you: { rank: number; best: number } | null;
};

/** `code` of a failed call. `network` is made up by the browser when no answer came back at all. */
export type GameErrorCode =
  | "bad_request"
  | "bad_token"
  | "expired"
  | "login_required"
  | "forbidden"
  | "wrong_player"
  | "season_changed"
  | "too_fast"
  | "too_slow"
  | "already_submitted"
  | "question_gone"
  | "round_changed"
  | "unavailable"
  | "network";

/** The browser's view of a call: a result either way, never a throw. */
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: GameErrorCode | null };

/** The four calls the page makes. The site uses `fetch`; the dev preview passes a fake. */
export type GameApi = {
  round(): Promise<ApiResult<RoundResponse>>;
  answer(
    token: string,
    index: number,
    choice: number | null,
  ): Promise<ApiResult<AnswerResult>>;
  score(
    token: string,
    choices: (number | null)[],
  ): Promise<ApiResult<ScoreResult>>;
  leaderboard(): Promise<ApiResult<LeaderboardResponse>>;
};
