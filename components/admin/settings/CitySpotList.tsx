"use client";

import {
  STATUS_LABEL,
  STATUS_TONE,
  linkLabel,
  modelColumn,
  spotWarning,
  type AdminSpot,
  type SpotOptions,
} from "@/lib/city/admin-view";

type Props = {
  /** By name. */
  items: AdminSpot[];
  options: SpotOptions;
  selectedId: string | null;
  onSelect: (id: string) => void;
};

/** The spots with what an editor scans for: status, link target and model. Editing happens in the editor below. */
export function CitySpotList({ items, options, selectedId, onSelect }: Props) {
  return (
    <ul className="adm-city-list" aria-label="City spots">
      {items.map((s) => {
        const warning = spotWarning(s, options);
        return (
          <li
            key={s.id}
            className={`adm-city-row${s.id === selectedId ? " adm-city-row-sel" : ""}`}
          >
            <span className="adm-city-text">
              <span className="adm-city-name">{s.name}</span>
              <span className="adm-city-meta">
                <span
                  className={`adm-badge adm-badge-${STATUS_TONE[s.status]}`}
                >
                  {STATUS_LABEL[s.status]}
                </span>
                <span className="adm-hint">{linkLabel(s, options)}</span>
                <span className="adm-hint">{modelColumn(s)}</span>
                {warning && (
                  <span className="adm-badge adm-badge-warn">{warning}</span>
                )}
              </span>
            </span>
            <button
              type="button"
              className="adm-btn adm-city-edit-btn"
              aria-pressed={s.id === selectedId}
              aria-label={`Edit ${s.name}`}
              onClick={() => onSelect(s.id)}
            >
              Edit
            </button>
          </li>
        );
      })}
    </ul>
  );
}
