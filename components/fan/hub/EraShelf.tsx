"use client";

import type { CSSProperties } from "react";
import { LinkButton } from "@/components/ui/Button";
import type { HubEra } from "@/lib/fan/hub-types";
import type { ResolvedTheme } from "@/lib/fan/hub-view";
import "@/styles/fan-hub.css";
import { eraGradient } from "./ThemePicker";

/** The discography shelf: pull a record and the page changes to that era. */
export function EraShelf({
  eras,
  theme,
  onPick,
}: {
  eras: HubEra[];
  theme: ResolvedTheme;
  onPick: (id: string) => void;
}) {
  return (
    <section className="hub-card" aria-labelledby="hub-shelf">
      <div className="hub-head">
        <div className="hub-head-text">
          <span className="hub-lbl">Discography shelf</span>
          <h2 id="hub-shelf" className="hub-h2">
            Pull a record. The page changes to that era.
          </h2>
        </div>
        <LinkButton href="/music">Open music page</LinkButton>
      </div>
      {eras.length > 0 ? (
        <>
          <div className="hub-shelf">
            {eras.map((e) => {
              const on = theme.era.id === e.id;
              return (
                <button
                  key={e.id}
                  type="button"
                  aria-label={e.title}
                  aria-pressed={on}
                  className={`hub-record${on ? " is-up" : ""}`}
                  onClick={() => onPick(e.id)}
                >
                  <span
                    className={`hub-disc${on ? " is-spinning" : ""}`}
                    style={{ "--g": eraGradient(e) } as CSSProperties}
                  />
                  <span className="hub-record-name">{e.title}</span>
                </button>
              );
            })}
          </div>
          <div className="hub-now">
            <span
              className="chip hub-now-chip"
              style={{ "--g": eraGradient(theme.era) } as CSSProperties}
            >
              Now showing
            </span>
            <span className="hub-now-title">{theme.era.title}</span>
            <span className="hub-muted">{theme.era.sub}</span>
          </div>
        </>
      ) : (
        <p className="hub-muted">
          The shelf is empty until a release is published.
        </p>
      )}
    </section>
  );
}
