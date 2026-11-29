import type { Metadata } from "next";
import { GameBoard } from "@/components/game/GameBoard";
import { getSessionUserId } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Quiz game | ILLIT Fan Site (unofficial)",
  description:
    "A multiple-choice quiz for the fandom: up to ten questions, a right-or-wrong answer after each pick, and a season leaderboard for signed-in players. An unofficial fan site.",
};

// The page knows who is signed in (the start card says whether a score will be saved), so it renders per request.
export const dynamic = "force-dynamic";

async function isSignedIn(): Promise<boolean> {
  try {
    return (await getSessionUserId()) !== null;
  } catch {
    // No sign-in service (local dev without secrets): the game still works as a guest.
    return false;
  }
}

export default async function GamePage() {
  return <GameBoard signedIn={await isSignedIn()} />;
}
