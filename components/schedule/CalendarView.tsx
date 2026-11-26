"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { IconButton } from "@/components/ui/IconButton";
import type { ScheduleEvent } from "@/lib/schedule/public-types";
import {
  dayLabel,
  monthGrid,
  monthLabel,
  shiftDay,
  shiftMonth,
  weekdayOf,
  WEEKDAYS,
  type CalendarDay,
} from "@/lib/schedule/public-view";
import { EventItem } from "./EventItem";

/** Key → how many days the focus moves. Home and End are handled separately (they depend on the weekday). */
const STEP: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

function dayName(day: CalendarDay): string {
  const label = dayLabel(day.key);
  if (day.events.length === 0) return label;
  if (day.events.length === 1) return `${label}, ${day.events[0].title}`;
  return `${label}, ${day.events.length} events`;
}

/**
 * A month grid (Sunday first, Korea days). One day button is in the tab order; arrow keys move between days,
 * Home/End jump to the week's ends, PageUp/PageDown change the month. Choosing a day lists its events below.
 */
export function CalendarView({
  events,
  initialDay,
  now,
}: {
  events: ScheduleEvent[];
  initialDay: string;
  now: Date;
}) {
  const [cursor, setCursor] = useState(initialDay);
  const [selected, setSelected] = useState<string | null>(null);
  const gridRef = useRef<HTMLTableElement>(null);
  const moveFocus = useRef(false);

  const month = cursor.slice(0, 7);
  const weeks = useMemo(() => monthGrid(events, month), [events, month]);
  const picked =
    selected && selected.startsWith(month)
      ? weeks.flat().find((d) => d.key === selected)
      : undefined;

  // After a key press moves the cursor, put the browser focus on the new day (the button may be in a new month).
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current
      ?.querySelector<HTMLButtonElement>(`[data-day="${cursor}"]`)
      ?.focus();
  }, [cursor]);

  const onKeyDown = (e: KeyboardEvent<HTMLTableElement>) => {
    let next: string | null = null;
    if (e.key in STEP) next = shiftDay(cursor, STEP[e.key]);
    else if (e.key === "Home") next = shiftDay(cursor, -weekdayOf(cursor));
    else if (e.key === "End") next = shiftDay(cursor, 6 - weekdayOf(cursor));
    else if (e.key === "PageUp") next = shiftMonth(cursor, -1);
    else if (e.key === "PageDown") next = shiftMonth(cursor, 1);
    if (!next) return;
    e.preventDefault();
    moveFocus.current = true;
    setCursor(next);
  };

  return (
    <div className="sched-cal-wrap">
      <section className="sched-cal sticker-card" aria-label="Calendar">
        <div className="sched-cal-head">
          <IconButton
            label="Previous month"
            onClick={() => setCursor(shiftMonth(cursor, -1))}
          >
            <ChevronLeft />
          </IconButton>
          <h2 id="sched-cal-month" aria-live="polite">
            {monthLabel(month)}
          </h2>
          <IconButton
            label="Next month"
            onClick={() => setCursor(shiftMonth(cursor, 1))}
          >
            <ChevronRight />
          </IconButton>
        </div>
        <table
          ref={gridRef}
          role="grid"
          aria-labelledby="sched-cal-month"
          className="sched-grid"
          onKeyDown={onKeyDown}
        >
          <thead>
            <tr>
              {WEEKDAYS.map((d) => (
                <th key={d.short} scope="col" abbr={d.long}>
                  {d.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0].key}>
                {week.map((day) =>
                  day.inMonth ? (
                    <td key={day.key}>
                      <button
                        type="button"
                        className="sched-day"
                        data-day={day.key}
                        data-has={day.events.length > 0 || undefined}
                        data-cancelled={
                          (day.events.length > 0 &&
                            day.events.every((e) => e.isCancelled)) ||
                          undefined
                        }
                        tabIndex={day.key === cursor ? 0 : -1}
                        aria-pressed={day.key === selected}
                        aria-label={dayName(day)}
                        onClick={() => {
                          setCursor(day.key);
                          setSelected(day.key);
                        }}
                      >
                        {day.day}
                      </button>
                    </td>
                  ) : (
                    <td key={day.key} aria-hidden="true" />
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="sched-cal-hint">
          Pink days have a show; a dashed outline means cancelled. Choose a day
          to see its events.
        </p>
      </section>

      <div className="sched-day-panel" aria-live="polite">
        {picked ? (
          <>
            <h3 className="sched-day-heading">{dayLabel(picked.key)}</h3>
            {picked.events.length > 0 ? (
              <ul className="sched-cards">
                {picked.events.map((event) => (
                  <li key={event.id}>
                    <EventItem event={event} now={now} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sched-empty-day">No shows on this day.</p>
            )}
          </>
        ) : (
          <p className="sched-empty-day">Choose a day to see what is on.</p>
        )}
      </div>
    </div>
  );
}
