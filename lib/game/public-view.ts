import type { AnswerState } from "@/components/ui/AnswerButton";
import type { AnswerResult, GameErrorCode } from "./public-types";
import { POINTS_PER_CORRECT } from "./types";

/** Pure helpers for the /game page. No server imports: client components use this file. */

export const GAME_PATH = "/game";

/** The sign-in page, coming back to the game afterwards. */
export const signInHref = `/auth/sign-in?redirectTo=${encodeURIComponent(GAME_PATH)}`;

/** Confetti is for a round with at least half the answers right. */
export function celebrates(correct: number, total: number): boolean {
  return total > 0 && correct * 2 >= total;
}

/** What the player has right so far, scored like the server does (100 a question). */
export function localScore(correct: number): number {
  return correct * POINTS_PER_CORRECT;
}

export function resultTitle(correct: number, total: number): string {
  if (total > 0 && correct === total) return "Perfect round!";
  if (celebrates(correct, total)) return "Nice round!";
  return "Good try!";
}

/** Width of the progress bar while answering question `index` (0-based): a question counts once it is answered. */
export function progressPercent(
  index: number,
  total: number,
  answered: boolean,
): number {
  if (total <= 0) return 0;
  const done = index + (answered ? 1 : 0);
  return Math.round((Math.min(done, total) / total) * 100);
}

/**
 * The look of one choice. Before the answer is known every choice is idle. Afterwards the right one is
 * correct, and the player's own wrong pick is wrong.
 */
export function choiceState(
  choice: number,
  picked: number | null,
  verdict: Pick<AnswerResult, "correctIndex"> | null,
): AnswerState {
  if (!verdict) return "idle";
  if (choice === verdict.correctIndex) return "correct";
  if (choice === picked) return "wrong";
  return "idle";
}

/** The sentence a screen reader hears when the answer comes back. */
export function verdictAnnouncement(
  verdict: AnswerResult,
  choices: readonly string[],
  picked: number | null,
): string {
  const right = choices[verdict.correctIndex] ?? "";
  let head: string;
  if (verdict.correct) head = "Correct!";
  else if (picked === null) head = `The answer is ${right}.`;
  else head = `Not quite. The answer is ${right}.`;
  return verdict.explanation ? `${head} ${verdict.explanation}` : head;
}

const MESSAGES: Record<GameErrorCode, string> = {
  bad_request: "Something went wrong with that request.",
  bad_token: "This round is no longer valid. Start a new round.",
  expired: "This round took too long and expired. Start a new round.",
  login_required: "Sign in to save your score.",
  forbidden: "This account cannot save scores.",
  wrong_player: "This round was started by someone else.",
  season_changed: "A new season has started, so this round was not saved.",
  too_fast: "That round was too quick to count.",
  too_slow: "That round took too long to count.",
  already_submitted: "This round is already saved.",
  question_gone: "This question was withdrawn.",
  round_changed: "This round's questions were withdrawn, so it was not saved.",
  unavailable: "The game is not available right now.",
  network: "Could not reach the server. Check your connection.",
};

export function errorMessage(code: GameErrorCode | null): string {
  return code ? MESSAGES[code] : MESSAGES.unavailable;
}

/** A failure worth trying again (the server or the network, not a verdict about this round). */
export function isRetryable(failure: {
  status: number;
  code: GameErrorCode | null;
}): boolean {
  return failure.code === "network" || failure.status >= 500;
}

export function rankLabel(rank: number): string {
  return `#${rank}`;
}

export function scoreLabel(score: number): string {
  return score.toLocaleString("en-US");
}

/** A link the page may open: http(s) only, else null. The editor already checks this; the page does not rely on it. */
export function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

export const CONFETTI_COUNT = 40;

const CONFETTI_COLORS = [
  "var(--pop)",
  "var(--butter)",
  "var(--mint)",
  "var(--sky)",
  "var(--blush)",
];

const frac = (n: number) => n - Math.floor(n);

export type ConfettiPiece = {
  /** Horizontal start, in percent of the card. */
  left: number;
  color: string;
  size: number;
  duration: number;
  delay: number;
  /** Sideways drift and spin by the end of the fall. */
  drift: number;
  spin: number;
};

/**
 * Where piece `i` of the burst starts and how it falls. Spread by irrational steps, so the pieces look random but
 * the same piece is always the same: no randomness at render time, nothing to differ between server and browser.
 */
export function confettiPiece(i: number): ConfettiPiece {
  return {
    left: Math.round(frac(i * 0.618034 + 0.13) * 96) + 2,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    size: 7 + Math.round(frac(i * 0.7548777) * 6),
    duration: Math.round((2.2 + frac(i * 0.5698403) * 1.4) * 100) / 100,
    delay: Math.round(frac(i * 0.8191725) * 0.9 * 100) / 100,
    drift: Math.round((frac(i * 0.3247179) - 0.5) * 160),
    spin: Math.round((frac(i * 0.4655712) - 0.5) * 1080),
  };
}

export const STAR_BURST_COUNT = 14;

export type StarBurstPiece = {
  /** Where the star ends up, relative to the card centre, in px. */
  dx: number;
  dy: number;
  /** Spin by the end of the flight, in degrees. */
  rot: number;
  size: number;
  /** Start delay in ms. */
  delay: number;
  color: string;
};

const STAR_BURST_COLORS = ["#ff4f9a", "#4d7cff", "#8be8d4", "#ffe66d"];

/**
 * Star `i` of the burst that plays when an answer is right: fanned round a circle, so the burst looks the same on
 * every render and matches between server and browser.
 */
export function starBurstPiece(i: number): StarBurstPiece {
  const angle = (i / STAR_BURST_COUNT) * Math.PI * 2;
  return {
    dx: Math.round(Math.cos(angle) * (160 + (i % 3) * 50)),
    dy: Math.round(Math.sin(angle) * (110 + (i % 4) * 30)),
    rot: (i * 47) % 360,
    size: 14 + (i % 3) * 6,
    delay: (i % 4) * 40,
    color: STAR_BURST_COLORS[i % STAR_BURST_COLORS.length],
  };
}
