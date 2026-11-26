"use client";

import { useSyncExternalStore } from "react";
import { yourTimeLabel } from "@/lib/schedule/public-view";
import { formatKstAndBangkok } from "@/lib/time";

const noSubscription = () => () => {};
const visitorZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * One show time: Korea and Thailand always, and "Your time" when the visitor's zone is neither.
 * The server (and the first client render) has no visitor zone, so the markup matches and nothing mismatches;
 * the extra line appears right after hydration.
 */
export function ShowTime({ iso }: { iso: string }) {
  const zone = useSyncExternalStore(noSubscription, visitorZone, () => null);
  const yours = yourTimeLabel(iso, zone);
  return (
    <time dateTime={iso} className="sched-time">
      <span>{formatKstAndBangkok(iso).label}</span>
      {yours && <span className="sched-yours">Your time: {yours}</span>}
    </time>
  );
}
