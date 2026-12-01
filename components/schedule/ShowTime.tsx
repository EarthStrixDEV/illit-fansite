"use client";

import { useSyncExternalStore } from "react";
import {
  showDateLabel,
  showDay,
  TIME_UNKNOWN_NOTE,
  yourTimeLabel,
} from "@/lib/schedule/public-view";
import type { ScheduleEvent } from "@/lib/schedule/public-types";
import { formatKstAndBangkok } from "@/lib/time";

const noSubscription = () => () => {};
const visitorZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * One show time: Korea and Thailand always, and "Your time" when the visitor's zone is neither.
 * The server (and the first client render) has no visitor zone, so the markup matches and nothing mismatches;
 * the extra line appears right after hydration.
 * For a time-unknown event it shows the date only, with a "Time to be announced" note: no clock time in any zone.
 */
export function ShowTime({
  iso,
  event,
}: {
  iso: string;
  event: Pick<ScheduleEvent, "timeUnknown" | "timeZone">;
}) {
  const zone = useSyncExternalStore(noSubscription, visitorZone, () => null);
  if (event.timeUnknown) {
    return (
      <time dateTime={showDay(event, iso)} className="sched-time">
        <span>{showDateLabel(event, iso)}</span>
        <span className="sched-yours">{TIME_UNKNOWN_NOTE}</span>
      </time>
    );
  }
  const yours = yourTimeLabel(iso, zone);
  return (
    <time dateTime={iso} className="sched-time">
      <span>{formatKstAndBangkok(iso).label}</span>
      {yours && <span className="sched-yours">Your time: {yours}</span>}
    </time>
  );
}
