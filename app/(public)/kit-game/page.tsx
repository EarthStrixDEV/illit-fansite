import { notFound } from "next/navigation";
import { PreviewBoard } from "./PreviewBoard";
import type { PreviewOptions } from "./sample-data";

export const metadata = { title: "Game preview", robots: { index: false } };

/**
 * Dev-only preview of /game with five generic sample questions and a sample API instead of /api/game.
 * `?guest=1` plays signed out, `?empty=1` has no questions, `?failround=1` makes starting fail, `?failsave=1` makes the
 * first save fail (the retry works), `?board=empty` or `?board=error` changes the leaderboard.
 */
export default async function KitGamePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const board =
    params.board === "empty" || params.board === "error"
      ? params.board
      : "full";
  const options: PreviewOptions = {
    guest: params.guest === "1",
    empty: params.empty === "1",
    failRound: params.failround === "1",
    failSave: params.failsave === "1",
    board,
  };
  return <PreviewBoard options={options} />;
}
