"use client";

import { useState } from "react";
import { BinderBoard } from "@/components/fan/binder/BinderBoard";
import {
  SAMPLE_ALBUMS,
  sampleApi,
  sampleCardsFor,
  sampleTrades,
  type PreviewOptions,
} from "./sample-data";

/** The real binder board with the in-memory sample API in place of /api/fan. */
export function PreviewBoard({ options }: { options: PreviewOptions }) {
  // Created once per mount: the sample trades live in this closure.
  const [api] = useState(() => sampleApi(options));
  return (
    <BinderBoard
      albums={SAMPLE_ALBUMS}
      albumId={options.album}
      cards={sampleCardsFor(options)}
      initialTrades={sampleTrades(options)}
      api={api}
      albumHref={(id) => `/kit-fan-binder?album=${id}`}
    />
  );
}
