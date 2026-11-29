"use client";

import { useState } from "react";
import { LiveRoom } from "@/components/fan/live/LiveRoom";
import {
  createSampleApi,
  sampleView,
  type PreviewOptions,
} from "./sample-data";

/** The real waiting room on a sample server. `serverNow` comes from the page render, like the real page. */
export function PreviewRoom({
  options,
  serverNow,
}: {
  options: PreviewOptions;
  serverNow: number;
}) {
  const [api] = useState(() => createSampleApi(options));
  const view = sampleView(serverNow, options);
  return (
    <LiveRoom
      {...view}
      signedIn={!options.guest}
      signInHref="/auth/sign-in"
      fandomName="GLLIT"
      floodColor="#FF8CC0"
      serverNow={serverNow}
      api={api}
    />
  );
}
