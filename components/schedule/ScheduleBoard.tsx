"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Star } from "@/components/ui/icons";
import { Tab, TabGroup } from "@/components/ui/Tab";
import type { ScheduleEvent } from "@/lib/schedule/public-types";
import {
  filterEvents,
  groupByMonth,
  initialCalendarDay,
  nextUpcomingShow,
  typeOptions,
  WHEN_OPTIONS,
  type ScheduleViewMode,
  type TypeFilter,
  type WhenFilter,
} from "@/lib/schedule/public-view";
import { CalendarView } from "./CalendarView";
import { EventList } from "./EventList";
import { NextUp } from "./NextUp";

// The page is cached, so its server-rendered "now" can be old. A live board re-reads the clock every minute,
// which keeps the Upcoming/Past chips and the Next up card right. The first client render uses the server's value.
function subscribeToMinute(onTick: () => void) {
  const timer = setInterval(onTick, 60_000);
  return () => clearInterval(timer);
}
const currentMinute = () => Math.floor(Date.now() / 60_000) * 60_000;
const noSubscription = () => () => {};
const noClock = () => null;

function useNow(serverNow: string, live: boolean): Date {
  const tick = useSyncExternalStore(
    live ? subscribeToMinute : noSubscription,
    live ? currentMinute : noClock,
    noClock,
  );
  return useMemo(() => new Date(tick ?? serverNow), [tick, serverNow]);
}

/**
 * The whole /schedule page body. Events come through props, so the dev preview renders it with sample data.
 * `now` is the server's clock; pass `live` on the real page so the board follows the visitor's clock after loading.
 */
export function ScheduleBoard({
  events,
  now: serverNow,
  live = false,
}: {
  events: ScheduleEvent[];
  now: string;
  live?: boolean;
}) {
  const now = useNow(serverNow, live);
  const [view, setView] = useState<ScheduleViewMode>("list");
  const [when, setWhen] = useState<WhenFilter>("all");
  const [type, setType] = useState<TypeFilter>("all");

  const next = useMemo(() => nextUpcomingShow(events, now), [events, now]);
  const types = useMemo(() => typeOptions(events), [events]);
  const visible = useMemo(
    () => filterEvents(events, { when, type }, now),
    [events, when, type, now],
  );
  const groups = useMemo(
    () => groupByMonth(visible, when === "upcoming" ? "asc" : "desc"),
    [visible, when],
  );
  // Open the calendar on the next show; later clock ticks must not move it, so it is read once.
  const [initialDay] = useState(() => initialCalendarDay(events, now));

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-10 pb-24 sm:px-6 sm:pt-12">
      <div className="flex flex-col gap-7">
        <header className="relative flex flex-col gap-3">
          <Star
            size={72}
            fill="#FFE66D"
            className="absolute top-0 right-[4%] max-sm:hidden motion-safe:animate-[spin_14s_linear_infinite]"
          />
          <h1 className="font-display text-[clamp(48px,7vw,88px)] leading-[0.95] font-black tracking-[-0.03em]">
            Tours &amp;{" "}
            <span className="inline-block -rotate-2 rounded-2xl bg-pop px-3.5 text-[#1e1b3a]">
              events
            </span>
          </h1>
          <p className="max-w-[60ch] text-[17px] leading-relaxed text-muted">
            Official dates only, each with a link to its source. Times show in
            Korea (KST) and Thailand (ICT), plus your own time when you are
            somewhere else.
          </p>
        </header>

        <NextUp next={next} />

        {events.length === 0 ? (
          <EmptyState>
            Nothing announced yet. Check back after the next official notice.
          </EmptyState>
        ) : (
          <>
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap justify-between gap-3">
                <TabGroup label="View">
                  <Tab
                    selected={view === "list"}
                    onClick={() => setView("list")}
                  >
                    List
                  </Tab>
                  <Tab
                    selected={view === "calendar"}
                    onClick={() => setView("calendar")}
                  >
                    Calendar
                  </Tab>
                </TabGroup>
                <TabGroup label="When">
                  {WHEN_OPTIONS.map((o) => (
                    <Tab
                      key={o.value}
                      selected={when === o.value}
                      onClick={() => setWhen(o.value)}
                    >
                      {o.label}
                    </Tab>
                  ))}
                </TabGroup>
              </div>
              <TabGroup label="Event type">
                <Tab selected={type === "all"} onClick={() => setType("all")}>
                  All
                </Tab>
                {types.map((o) => (
                  <Tab
                    key={o.value}
                    selected={type === o.value}
                    onClick={() => setType(o.value)}
                  >
                    {o.label}
                  </Tab>
                ))}
              </TabGroup>
              <p className="sr-only" role="status">
                {visible.length} {visible.length === 1 ? "event" : "events"}{" "}
                shown
              </p>
            </div>

            {view === "calendar" ? (
              <CalendarView
                events={visible}
                initialDay={initialDay}
                now={now}
              />
            ) : groups.length > 0 ? (
              <EventList groups={groups} now={now} />
            ) : (
              <EmptyState
                action={
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setWhen("all");
                      setType("all");
                    }}
                  >
                    Show everything
                  </Button>
                }
              >
                No events match these filters.
              </EmptyState>
            )}
          </>
        )}
      </div>
    </div>
  );
}
