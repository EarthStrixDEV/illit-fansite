import { Chip } from "@/components/ui/Chip";
import { Countdown } from "@/components/ui/Countdown";
import { EmptyState } from "@/components/ui/EmptyState";
import type { ScheduleEvent } from "@/lib/schedule/public-types";
import { ShowTime } from "./ShowTime";

/** The butter "Next up" card with the countdown, or an honest empty state when no show is announced. */
export function NextUp({
  next,
}: {
  next: { event: ScheduleEvent; show: string } | null;
}) {
  if (!next) {
    return (
      <section aria-label="Next up">
        <EmptyState>
          No upcoming show is announced yet. Check back after the next official
          notice.
        </EmptyState>
      </section>
    );
  }
  const { event, show } = next;
  const place = [event.city, event.venue].filter(Boolean).join(" · ");
  return (
    <section aria-label="Next up" className="sched-next">
      <div className="sched-next-text">
        <Chip tone="ink" className="self-start">
          Next up
        </Chip>
        <h2 className="sched-next-title">{event.title}</h2>
        {place && <p>{place}</p>}
        <p>
          <ShowTime iso={show} event={event} />
        </p>
      </div>
      {/* A time-unknown event has no start to count down to: the card shows its date only. */}
      {!event.timeUnknown && <Countdown target={show} />}
    </section>
  );
}
