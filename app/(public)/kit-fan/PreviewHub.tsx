"use client";

import { useRef } from "react";
import { FanHub } from "@/components/fan/hub/FanHub";
import type { SaveProfile } from "@/components/fan/hub/profile-api";
import { DEFAULT_THEME, whenText } from "@/lib/fan/hub-view";
import {
  sampleCountdown,
  sampleEras,
  sampleFallback,
  sampleMembers,
  type PreviewOptions,
} from "./sample-data";

/** /fan with sample data and a fake saver (no server call). The server clock is the page's render time. */
export function PreviewHub({
  options,
  nowMs,
}: {
  options: PreviewOptions;
  nowMs: number;
}) {
  const failed = useRef(false);
  const saveProfile: SaveProfile = async (change) => {
    await new Promise((r) => setTimeout(r, 300));
    if (options.failSave && !failed.current) {
      failed.current = true;
      return { ok: false, error: "Sample failure. Try again." };
    }
    return { ok: true, nickname: change.nickname ?? "Sample fan", day: 1 };
  };

  const countdown =
    options.countdown === "published"
      ? sampleCountdown(nowMs, options.room)
      : options.countdown === "fallback"
        ? sampleFallback(nowMs)
        : null;

  return (
    <FanHub
      fandomName="Fans"
      viewer={options.viewer}
      members={options.empty ? [] : sampleMembers()}
      eras={options.empty ? [] : sampleEras()}
      countdown={countdown}
      when={countdown ? whenText(countdown.targetAt) : null}
      initialTheme={DEFAULT_THEME}
      serverNow={nowMs}
      wrappedYear={2026}
      saveProfile={saveProfile}
    />
  );
}
