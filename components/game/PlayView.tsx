"use client";

import { useEffect, useId, useRef } from "react";
import { AnswerButton } from "@/components/ui/AnswerButton";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Star } from "@/components/ui/icons";
import type { AnswerResult, GameErrorCode } from "@/lib/game/public-types";
import {
  choiceState,
  errorMessage,
  progressPercent,
  safeHttpUrl,
  scoreLabel,
  verdictAnnouncement,
} from "@/lib/game/public-view";
import type { PublicQuestion } from "@/lib/game/types";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import "@/styles/game.css";
import { StarBurst } from "./StarBurst";

export type Step =
  | { name: "choosing"; error: GameErrorCode | null }
  | { name: "checking"; picked: number }
  /** `verdict` is null when the question was withdrawn mid-round and could not be graded. */
  | { name: "answered"; picked: number; verdict: AnswerResult | null };

/**
 * One question. Choices are disabled while an answer is being checked and after it is known; the verdict panel
 * (explanation, source, Next) then takes the keyboard focus, and a polite live region announces the result.
 */
export function PlayView({
  question,
  index,
  total,
  season,
  score,
  step,
  onChoose,
  onNext,
  onQuit,
}: {
  question: PublicQuestion;
  index: number;
  total: number;
  season: string;
  /** Points so far this round. */
  score: number;
  step: Step;
  onChoose: (picked: number) => void;
  onNext: () => void;
  onQuit: () => void;
}) {
  const questionId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const answered = step.name === "answered";
  const verdict = answered ? step.verdict : null;
  const reducedMotion = useReducedMotion();
  const picked =
    step.name === "checking" || step.name === "answered" ? step.picked : null;

  // A new question takes the focus, so a keyboard or screen reader user starts at its text.
  useEffect(() => {
    heading.current?.focus();
  }, [index]);
  // Once the answer is in, the next thing to do is the Next button.
  useEffect(() => {
    if (answered) nextButton.current?.focus();
  }, [answered]);

  const source = verdict ? safeHttpUrl(verdict.sourceUrl) : null;
  const announcement = verdict
    ? verdictAnnouncement(verdict, question.choices, picked)
    : step.name === "answered"
      ? "This question was withdrawn."
      : "";

  return (
    <div className="relative flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2">
          <Star size={22} />
          <span className="font-display text-[22px] font-extrabold tabular-nums">
            {scoreLabel(score)}
          </span>
          <span className="text-[13px] text-muted">score</span>
        </span>
        <Chip tone="butter">Season {season}</Chip>
        <Button variant="secondary" onClick={onQuit} className="game-quit">
          Quit
        </Button>
      </div>
      <div className="flex items-center gap-3">
        <p className="text-[13px] whitespace-nowrap text-muted">
          Question {index + 1} of {total}
        </p>
        <div
          className="game-progress"
          role="progressbar"
          aria-label="Round progress"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={index + (answered ? 1 : 0)}
        >
          <div
            className="game-progress-fill"
            style={{ width: `${progressPercent(index, total, answered)}%` }}
          />
        </div>
      </div>

      <h2
        id={questionId}
        ref={heading}
        tabIndex={-1}
        className="game-question game-focus-title"
      >
        {question.question}
      </h2>

      <div
        role="group"
        aria-labelledby={questionId}
        aria-busy={step.name === "checking" || undefined}
        className="game-choices"
        data-answered={answered || undefined}
      >
        {question.choices.map((choice, i) => (
          <AnswerButton
            key={i}
            state={choiceState(i, picked, verdict)}
            disabled={step.name !== "choosing"}
            onClick={() => onChoose(i)}
          >
            {choice}
          </AnswerButton>
        ))}
      </div>

      {step.name === "choosing" && step.error && (
        <p role="alert" className="game-note">
          {errorMessage(step.error)} Pick an answer to try again.
        </p>
      )}

      <div role="status" className="sr-only">
        {announcement}
      </div>

      {answered && (
        <div
          className="game-verdict"
          data-correct={verdict ? verdict.correct : undefined}
        >
          <div className="game-verdict-body">
            <p className="game-verdict-title">
              {verdict
                ? verdict.correct
                  ? "Correct!"
                  : "Not quite"
                : "This question was withdrawn"}
            </p>
            {verdict?.explanation && <p>{verdict.explanation}</p>}
            {source && (
              <a
                href={source}
                target="_blank"
                rel="noopener noreferrer"
                className="game-source"
              >
                Source
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </div>
          <Button ref={nextButton} onClick={onNext}>
            {index + 1 < total ? "Next question" : "See results"}
          </Button>
        </div>
      )}

      {verdict?.correct && !reducedMotion && <StarBurst key={index} />}
    </div>
  );
}
