"use client";

import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import type { GameErrorCode } from "@/lib/game/public-types";
import { errorMessage, scoreLabel, signInHref } from "@/lib/game/public-view";
import { POINTS_PER_CORRECT, ROUND_SIZE } from "@/lib/game/types";
import "@/styles/game.css";
import Link from "next/link";

export type StartState =
  | { name: "start" }
  | { name: "loading" }
  | {
      name: "unavailable";
      reason: "not_enough" | "error";
      code: GameErrorCode | null;
    };

/** The card before and between rounds: how it works, Start, and the empty and error states of starting. */
export function StartCard({
  stage,
  signedIn,
  season,
  best,
  onStart,
}: {
  stage: StartState;
  signedIn: boolean;
  /** The current season, once the leaderboard has told us; null until then. */
  season: string | null;
  /** The signed-in player's best score this season, once the leaderboard has told us; null if none. */
  best: number | null;
  onStart: () => void;
}) {
  const loading = stage.name === "loading";

  if (loading)
    return (
      <div role="status" aria-busy="true" className="flex flex-col gap-4">
        <span className="sr-only">Loading questions</span>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );

  return (
    <div className="flex flex-col gap-5">
      <div aria-hidden="true" className="game-banner">
        <span>?</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[22px] font-extrabold">Quiz</h2>
        {season ? (
          <Chip tone="butter">Season {season}</Chip>
        ) : (
          <Skeleton className="h-7 w-24 !rounded-full" />
        )}
      </div>

      <ol className="game-steps">
        <li>
          Up to {ROUND_SIZE} multiple-choice questions, in a random order.
        </li>
        <li>Pick an answer and you see right away if it was right.</li>
        <li>Each right answer is worth {POINTS_PER_CORRECT} points.</li>
        <li>
          {signedIn
            ? "Your score is saved to the leaderboard when you finish."
            : "Sign in to save your score to the leaderboard. You can play without it."}
        </li>
      </ol>

      {signedIn && (
        <p className="text-[13px] text-muted">
          Best:{" "}
          <strong className="text-ink">
            {best === null ? "no score yet" : scoreLabel(best)}
          </strong>
        </p>
      )}

      {stage.name === "unavailable" && (
        <div role="alert">
          {stage.reason === "not_enough" ? (
            <EmptyState>
              No questions yet. The quiz opens once enough questions are added.
            </EmptyState>
          ) : (
            <EmptyState>
              Could not start a round. {errorMessage(stage.code)}
            </EmptyState>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={onStart}>
          {stage.name === "unavailable" ? "Try again" : "Start"}
        </Button>
        {!signedIn && (
          <Link href={signInHref} className="game-link">
            Sign in to save your score
          </Link>
        )}
      </div>
    </div>
  );
}
