"use client";

import { useEffect, useRef } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Star } from "@/components/ui/icons";
import type { GameErrorCode, ScoreResult } from "@/lib/game/public-types";
import {
  celebrates,
  errorMessage,
  resultTitle,
  scoreLabel,
  signInHref,
} from "@/lib/game/public-view";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import "@/styles/game.css";
import { Confetti } from "./Confetti";

export type SaveState =
  | { name: "saving" }
  | { name: "saved"; result: ScoreResult }
  | { name: "failed"; code: GameErrorCode | null; retryable: boolean }
  | { name: "guest" };

/**
 * The end of a round: the score, confetti when at least half were right (a still sparkle when motion is off or
 * fewer were right), and what happened to the score: saved, saving, failed with a retry, or sign in to save.
 */
export function ResultView({
  score,
  correct,
  total,
  best,
  save,
  onRetrySave,
  onPlayAgain,
}: {
  score: number;
  correct: number;
  total: number;
  /** The player's best score this season, once the server has said. */
  best: number | null;
  save: SaveState;
  onRetrySave: () => void;
  onPlayAgain: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const reducedMotion = useReducedMotion();
  const party = celebrates(correct, total) && !reducedMotion;

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="relative flex flex-col items-center gap-5 py-4 text-center">
      {party ? (
        <Confetti />
      ) : (
        <>
          <Star
            size={44}
            fill="#FFE66D"
            className="absolute top-2 left-[10%]"
          />
          <Star
            size={28}
            fill="#FF4F9A"
            className="absolute top-14 right-[12%]"
          />
        </>
      )}

      <h2
        ref={heading}
        tabIndex={-1}
        className="game-focus-title font-display text-3xl font-black tracking-tight"
      >
        {resultTitle(correct, total)}
      </h2>
      <p className="game-score" aria-label={`${score} points`}>
        {scoreLabel(score)}
      </p>
      <p className="text-lg text-muted">
        {correct} of {total} right
      </p>

      <div role="status" className="flex flex-col items-center gap-3">
        {save.name === "saving" && (
          <p className="text-muted">Saving your score…</p>
        )}
        {save.name === "saved" && (
          <>
            <Chip tone="mint">Saved</Chip>
            {best !== null && (
              <p className="text-muted">
                Your best this season: <strong>{scoreLabel(best)}</strong>
              </p>
            )}
          </>
        )}
        {save.name === "failed" && (
          <>
            <p className="game-note">
              Your score was not saved. {errorMessage(save.code)}
            </p>
            {save.retryable && (
              <Button variant="secondary" onClick={onRetrySave}>
                Try saving again
              </Button>
            )}
            {save.code === "login_required" && (
              <LinkButton href={signInHref}>
                Sign in to save your score
              </LinkButton>
            )}
          </>
        )}
        {save.name === "guest" && (
          <LinkButton href={signInHref}>Sign in to save your score</LinkButton>
        )}
      </div>

      <Button
        variant={save.name === "guest" ? "secondary" : "primary"}
        onClick={onPlayAgain}
      >
        Play again
      </Button>
    </div>
  );
}
