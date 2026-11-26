import type { MonthGroup } from "@/lib/schedule/public-view";
import { EventItem } from "./EventItem";

/** The list view: one section per Korea month, one card per event. */
export function EventList({
  groups,
  now,
}: {
  groups: MonthGroup[];
  now: Date;
}) {
  return (
    <div className="sched-list">
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`month-${group.key}`}>
          <h2 id={`month-${group.key}`} className="sched-month">
            {group.label}
            <span>
              · {group.events.length}{" "}
              {group.events.length === 1 ? "stop" : "stops"}
            </span>
          </h2>
          <ul className="sched-cards">
            {group.events.map((event) => (
              <li key={event.id}>
                <EventItem event={event} now={now} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
