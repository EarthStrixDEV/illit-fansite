import { Chip, type ChipTone } from "@/components/ui/Chip";
import { LinkButton } from "@/components/ui/Button";
import type { ScheduleEvent } from "@/lib/schedule/public-types";
import { dateBlock } from "@/lib/schedule/public-view";
import {
  EVENT_TYPE_LABEL,
  eventPhase,
  type EventPhase,
} from "@/lib/schedule/types";
import { ShowTime } from "./ShowTime";

const PHASE: Record<EventPhase, { label: string; tone: ChipTone }> = {
  upcoming: { label: "Upcoming", tone: "pop" },
  past: { label: "Past", tone: "past" },
  cancelled: { label: "Cancelled", tone: "soldout" },
};

/** One tour stop: the date block, where, every show time, its status and the official links. Cancelled stays visible, struck through. */
export function EventItem({ event, now }: { event: ScheduleEvent; now: Date }) {
  const phase = eventPhase(event, now);
  const block = dateBlock(event);
  const place = [event.city, event.venue].filter(Boolean).join(" · ");
  const headingId = `event-${event.id}`;

  return (
    <article
      className="sched-card"
      data-phase={phase}
      aria-labelledby={headingId}
    >
      <div className="sched-date">
        <span className="sched-date-month">{block.month}</span>
        <span className="sched-date-day">{block.day}</span>
        {block.weekday && (
          <span className="sched-date-weekday">{block.weekday}</span>
        )}
      </div>
      <div className="sched-body">
        <p className="sched-type">{EVENT_TYPE_LABEL[event.eventType]}</p>
        <h3 id={headingId} className="sched-title">
          {event.title}
        </h3>
        {place && <p className="sched-place">{place}</p>}
        <ul className="sched-shows" aria-label="Show times">
          {event.shows.map((show) => (
            <li key={show}>
              <ShowTime iso={show} event={event} />
            </li>
          ))}
        </ul>
        {(event.sourceUrl || (event.ticketUrl && phase === "upcoming")) && (
          <div className="sched-links">
            {event.ticketUrl && phase === "upcoming" && (
              <LinkButton
                href={event.ticketUrl}
                target="_blank"
                aria-label={`Tickets for ${event.title} (opens in a new tab)`}
              >
                Tickets
              </LinkButton>
            )}
            {event.sourceUrl && (
              <a
                href={event.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="sched-link"
                aria-label={`Source for ${event.title} (opens in a new tab)`}
              >
                Source
              </a>
            )}
          </div>
        )}
      </div>
      <div className="sched-status">
        <Chip tone={PHASE[phase].tone}>{PHASE[phase].label}</Chip>
      </div>
    </article>
  );
}
