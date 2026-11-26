"use client";

import { eventStatusBadge, formatShowDays } from "@/lib/schedule/admin-view";
import type { AdminEvent } from "@/lib/schedule/admin-view";
import { EVENT_TYPE_LABEL } from "@/lib/schedule/types";

type Props = {
  items: AdminEvent[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

/** The event list. Dates are the venue's own calendar days; nothing is reordered here (newest first from the server). */
export function EventTable({ items, selectedId, onSelect }: Props) {
  return (
    <div className="adm-table-scroll">
      <table className="adm-table adm-m-table">
        <thead>
          <tr>
            <th scope="col">Event</th>
            <th scope="col">Dates</th>
            <th scope="col" className="adm-m-hide-sm">
              Type
            </th>
            <th scope="col" className="adm-m-hide-sm">
              Source
            </th>
            <th scope="col">Status</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((e) => {
            const selected = e.id === selectedId;
            const days = formatShowDays(e.showDates);
            const badge = eventStatusBadge(e);
            const place = [e.city, e.venue].filter(Boolean).join(" · ");
            return (
              <tr
                key={e.id}
                className={`adm-m-row${selected ? " adm-m-row-sel" : ""}`}
              >
                <td>
                  <span className="flex flex-col">
                    <span className="font-semibold">{e.title}</span>
                    <span className="adm-m-sub">
                      {place || "City and venue missing"}
                    </span>
                  </span>
                </td>
                <td className="adm-mono whitespace-nowrap text-[13px]">
                  <span className="flex flex-col">
                    <span>{days.label}</span>
                    <span className="adm-m-sub">{days.year}</span>
                  </span>
                </td>
                <td className="adm-m-hide-sm">
                  <span className="adm-badge adm-badge-neutral">
                    {EVENT_TYPE_LABEL[e.eventType]}
                  </span>
                </td>
                <td className="adm-m-hide-sm">
                  {e.sourceUrl?.trim() ? (
                    <span className="adm-badge adm-badge-ok">
                      Official source
                    </span>
                  ) : (
                    <span className="adm-badge adm-badge-bad">Missing</span>
                  )}
                </td>
                <td>
                  <span className={`adm-badge adm-badge-${badge.tone}`}>
                    {badge.label}
                  </span>
                </td>
                <td>
                  <button
                    type="button"
                    className="adm-btn adm-s-edit"
                    aria-pressed={selected}
                    aria-label={`Edit ${e.title}, ${e.city || "no city"}`}
                    onClick={() => onSelect(e.id)}
                  >
                    Edit
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
