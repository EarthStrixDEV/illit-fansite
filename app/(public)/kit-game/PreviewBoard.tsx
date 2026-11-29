"use client";

import { useMemo } from "react";
import { GameBoard } from "@/components/game/GameBoard";
import { sampleApi, type PreviewOptions } from "./sample-data";

/** The real game board with the sample API in place of /api/game. */
export function PreviewBoard({ options }: { options: PreviewOptions }) {
  const api = useMemo(() => sampleApi(options), [options]);
  return <GameBoard signedIn={!options.guest} api={api} />;
}
