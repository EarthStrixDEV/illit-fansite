"use client";

import type { CSSProperties } from "react";
import type { HubEra, HubMember } from "@/lib/fan/hub-types";
import type { ResolvedTheme } from "@/lib/fan/hub-view";
import "@/styles/fan-hub.css";

export const eraGradient = (e: Pick<HubEra, "from" | "to">) =>
  `linear-gradient(135deg, ${e.from}, ${e.to})`;

/** Bias mode (pick a member: the page wears her color) and era theming (pick a release). */
export function ThemePicker({
  members,
  eras,
  theme,
  note,
  onPickBias,
  onPickEra,
  onUseEra,
}: {
  members: HubMember[];
  eras: HubEra[];
  theme: ResolvedTheme;
  /** A save problem to tell the fan about, or null. */
  note: string | null;
  onPickBias: (id: string) => void;
  onPickEra: (id: string) => void;
  onUseEra: () => void;
}) {
  return (
    <section className="hub-card" aria-labelledby="hub-bias">
      <div className="hub-head">
        <div className="hub-head-text">
          <span className="hub-lbl">Bias mode</span>
          <h2 id="hub-bias" className="hub-h2">
            Who’s your bias? The site wears her color.
          </h2>
        </div>
        {theme.bias && (
          <button type="button" className="hub-pill" onClick={onUseEra}>
            Use era colors instead
          </button>
        )}
      </div>
      {members.length > 0 ? (
        <div className="hub-row">
          {members.map((m) => {
            const on = theme.bias?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                className="hub-pill"
                style={{ "--pill-c": m.color } as CSSProperties}
                onClick={() => onPickBias(m.id)}
              >
                <span className="hub-dot" style={{ background: m.color }} />
                {m.name}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="hub-muted">No members are published yet.</p>
      )}
      <div className="hub-sub">
        <span className="hub-lbl">Era theming</span>
        {eras.length > 0 ? (
          <div className="hub-row">
            {eras.map((e) => {
              const on = !theme.bias && theme.era.id === e.id;
              return (
                <button
                  key={e.id}
                  type="button"
                  aria-pressed={on}
                  className="hub-pill"
                  style={{ "--pill-c": "var(--pop-ink)" } as CSSProperties}
                  onClick={() => onPickEra(e.id)}
                >
                  <span
                    className="hub-dot"
                    style={{ background: eraGradient(e) }}
                  />
                  {e.title}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="hub-muted">No releases are published yet.</p>
        )}
      </div>
      {note && (
        <p className="hub-error" role="status">
          {note}
        </p>
      )}
    </section>
  );
}
