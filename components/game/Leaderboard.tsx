"use client";

import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import type { LeaderboardResponse } from "@/lib/game/public-types";
import { rankLabel, scoreLabel } from "@/lib/game/public-view";
import "@/styles/game.css";

export type BoardState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ok"; data: LeaderboardResponse };

/** The top 10 of the season. Loading, empty and error each have their own state; the caller does the fetching. */
export function Leaderboard({
  board,
  onRetry,
}: {
  board: BoardState;
  onRetry: () => void;
}) {
  return (
    <aside
      aria-labelledby="game-leaderboard-title"
      className="sticker-card game-card flex min-w-0 flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="game-leaderboard-title"
          className="font-display text-[22px] font-extrabold"
        >
          Leaderboard
        </h2>
        {board.status === "ok" && (
          <Chip tone="butter">Season {board.data.season}</Chip>
        )}
      </div>

      {board.status === "loading" && (
        <div role="status" aria-busy="true" className="flex flex-col gap-2.5">
          <span className="sr-only">Loading the leaderboard</span>
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-11 w-full !rounded-2xl" />
          ))}
        </div>
      )}

      {board.status === "error" && (
        <EmptyState
          action={
            <Button variant="secondary" onClick={onRetry}>
              Try again
            </Button>
          }
        >
          Could not load the leaderboard.
        </EmptyState>
      )}

      {board.status === "ok" && <Rows data={board.data} />}
    </aside>
  );
}

function Rows({ data }: { data: LeaderboardResponse }) {
  const { rows, you } = data;
  if (rows.length === 0)
    return (
      <EmptyState>No scores yet. Play a round to get on the board.</EmptyState>
    );

  // The player's own row sits below the list when they are not in the top 10.
  const outside = you && !rows.some((r) => r.rank === you.rank) ? you : null;
  return (
    <>
      <ol className="game-board">
        {rows.map((row) => (
          <li
            key={row.rank}
            className="game-board-row"
            data-you={you?.rank === row.rank || undefined}
          >
            <span className="game-board-rank">{rankLabel(row.rank)}</span>
            <span className="game-board-name">
              {row.name}
              {you?.rank === row.rank && (
                <span className="sr-only"> (you)</span>
              )}
            </span>
            <span className="game-board-score">{scoreLabel(row.score)}</span>
          </li>
        ))}
      </ol>
      {outside && (
        <p className="game-board-row" data-you="true">
          <span className="game-board-rank">{rankLabel(outside.rank)}</span>
          <span className="game-board-name">You</span>
          <span className="game-board-score">{scoreLabel(outside.best)}</span>
        </p>
      )}
      <p className="text-xs text-muted">Top 10 this season.</p>
    </>
  );
}
