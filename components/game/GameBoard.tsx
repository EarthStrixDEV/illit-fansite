"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Star } from "@/components/ui/icons";
import type { GameApi, ScoreResult } from "@/lib/game/public-types";
import { isRetryable, localScore } from "@/lib/game/public-view";
import type { PublicQuestion } from "@/lib/game/types";
import { gameApi } from "./api-client";
import { Leaderboard, type BoardState } from "./Leaderboard";
import { PlayView, type Step } from "./PlayView";
import { ResultView, type SaveState } from "./ResultView";
import { StartCard, type StartState } from "./StartCard";

type Round = {
  token: string;
  season: string;
  signedIn: boolean;
  questions: PublicQuestion[];
  index: number;
  /** The player's pick per question, in the order asked; null while unanswered. */
  choices: (number | null)[];
  correct: number;
  step: Step;
};

type Stage =
  | StartState
  | { name: "playing"; round: Round }
  | { name: "finished"; round: Round; save: SaveState };

/**
 * The whole /game page body: the quiz on the left, the leaderboard beside it. Every call goes through `api`
 * (the site passes the real one, the dev preview a fake). The server grades each answer and works out the
 * score; this component only keeps what the player picked.
 */
export function GameBoard({
  signedIn,
  api = gameApi,
}: {
  /** From the server's session check, so the start card can say whether a score will be saved. */
  signedIn: boolean;
  api?: GameApi;
}) {
  const [stage, setStage] = useState<Stage>({ name: "start" });
  const [board, setBoard] = useState<BoardState>({ status: "loading" });
  // Bumps when a round starts or ends, so an answer that arrives for an abandoned round is dropped.
  const run = useRef(0);
  const boardRun = useRef(0);

  const loadBoard = useCallback(async () => {
    const id = ++boardRun.current;
    const res = await api.leaderboard();
    if (id !== boardRun.current) return;
    setBoard(res.ok ? { status: "ok", data: res.data } : { status: "error" });
  }, [api]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  // Back to the start card, dropping any answer or save still in flight; the board is read again in case it was saved.
  const quit = () => {
    run.current++;
    setStage({ name: "start" });
    void loadBoard();
  };

  const retryBoard = () => {
    setBoard({ status: "loading" });
    void loadBoard();
  };

  const start = async () => {
    const id = ++run.current;
    setStage({ name: "loading" });
    const res = await api.round();
    if (id !== run.current) return;
    if (!res.ok) {
      setStage({ name: "unavailable", reason: "error", code: res.code });
    } else if (res.data.status === "not_enough") {
      setStage({ name: "unavailable", reason: "not_enough", code: null });
    } else {
      const { token, season, signedIn: inRound, questions } = res.data;
      setStage({
        name: "playing",
        round: {
          token,
          season,
          signedIn: inRound,
          questions,
          index: 0,
          choices: questions.map(() => null),
          correct: 0,
          step: { name: "choosing", error: null },
        },
      });
    }
  };

  const submit = async (round: Round) => {
    const id = run.current;
    setStage({ name: "finished", round, save: { name: "saving" } });
    const res = await api.score(round.token, round.choices);
    if (id !== run.current) return;
    if (res.ok) {
      setStage({
        name: "finished",
        round,
        save: { name: "saved", result: res.data },
      });
      void loadBoard();
    } else {
      setStage({
        name: "finished",
        round,
        save: {
          name: "failed",
          code: res.code,
          retryable: isRetryable(res),
        },
      });
    }
  };

  const choose = async (round: Round, picked: number) => {
    if (round.step.name !== "choosing") return;
    const id = run.current;
    const asked = round.index;
    setStage({
      name: "playing",
      round: { ...round, step: { name: "checking", picked } },
    });
    const res = await api.answer(round.token, asked, picked);
    if (id !== run.current) return;

    const choices = round.choices.map((c, i) => (i === asked ? picked : c));
    if (res.ok) {
      setStage({
        name: "playing",
        round: {
          ...round,
          choices,
          correct: round.correct + (res.data.correct ? 1 : 0),
          step: { name: "answered", picked, verdict: res.data },
        },
      });
    } else if (res.code === "question_gone") {
      // The question was withdrawn while the round was open: it cannot be graded, so the player moves on.
      setStage({
        name: "playing",
        round: {
          ...round,
          choices,
          step: { name: "answered", picked, verdict: null },
        },
      });
    } else {
      setStage({
        name: "playing",
        round: {
          ...round,
          step: { name: "choosing", error: res.code ?? "unavailable" },
        },
      });
    }
  };

  const next = (round: Round) => {
    if (round.index + 1 < round.questions.length) {
      setStage({
        name: "playing",
        round: {
          ...round,
          index: round.index + 1,
          step: { name: "choosing", error: null },
        },
      });
    } else if (round.signedIn) {
      void submit(round);
    } else {
      setStage({ name: "finished", round, save: { name: "guest" } });
    }
  };

  const inRound = stage.name === "playing" || stage.name === "finished";

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-10 pb-24 sm:px-6 sm:pt-12">
      <div className="flex flex-col gap-7">
        <header className="relative flex flex-col gap-3">
          <Star
            size={90}
            fill="#FFE66D"
            className="absolute top-0 right-[7%] max-sm:hidden motion-safe:animate-[spin_14s_linear_infinite]"
          />
          {inRound && (
            <nav aria-label="Breadcrumb" className="text-sm text-muted">
              <button type="button" onClick={quit} className="game-crumb">
                Game
              </button>{" "}
              / <span className="font-bold text-ink">Quiz</span>
            </nav>
          )}
          <h1 className="font-display text-[clamp(44px,6.5vw,84px)] leading-[0.98] font-black tracking-[-0.03em]">
            How well do you know{" "}
            <span className="inline-block -rotate-2 rounded-2xl bg-pop px-3.5 text-[#1e1b3a]">
              ILLIT?
            </span>
          </h1>
          <p className="max-w-[60ch] text-[17px] leading-relaxed text-muted">
            Every question comes from verified facts. Answer up to ten and see
            right away if you got each one. Sign in to put your score on the
            season leaderboard.
          </p>
        </header>

        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section
            aria-label="Quiz"
            className="sticker-card game-card relative mx-auto w-full min-w-0 max-w-[720px]"
          >
            {stage.name === "playing" ? (
              <PlayView
                question={stage.round.questions[stage.round.index]}
                index={stage.round.index}
                total={stage.round.questions.length}
                season={stage.round.season}
                score={localScore(stage.round.correct)}
                step={stage.round.step}
                onChoose={(picked) => void choose(stage.round, picked)}
                onNext={() => next(stage.round)}
                onQuit={quit}
              />
            ) : stage.name === "finished" ? (
              <ResultView
                {...resultNumbers(stage.round, stage.save)}
                save={stage.save}
                onRetrySave={() => void submit(stage.round)}
                onPlayAgain={() => void start()}
              />
            ) : (
              <StartCard
                stage={stage}
                signedIn={signedIn}
                season={board.status === "ok" ? board.data.season : null}
                best={
                  board.status === "ok" ? (board.data.you?.best ?? null) : null
                }
                onStart={() => void start()}
              />
            )}
          </section>

          <Leaderboard board={board} onRetry={retryBoard} />
        </div>
      </div>
    </div>
  );
}

/** The server's numbers once the round is saved; until then what the player has right, scored the same way. */
function resultNumbers(round: Round, save: SaveState) {
  if (save.name === "saved") {
    const { score, correct, total, best }: ScoreResult = save.result;
    return { score, correct, total, best };
  }
  return {
    score: localScore(round.correct),
    correct: round.correct,
    total: round.questions.length,
    best: null,
  };
}
