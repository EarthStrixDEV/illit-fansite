"use client";

import { useId } from "react";
import { FACT_LABEL_SUGGESTIONS } from "@/lib/members/admin-view";
import { emptyFact, type DraftFact, type FactErrors } from "./draft";

type Props = {
  facts: DraftFact[];
  onChange: (facts: DraftFact[]) => void;
  /** By fact key; only given once the editor shows errors. */
  errors: Record<string, FactErrors>;
};

/** Facts as key-value rows. Each fact carries its own source URL; the site only publishes sourced facts. */
export function FactsEditor({ facts, onChange, errors }: Props) {
  const uid = useId();
  const listId = `${uid}-labels`;
  const usedLabels = new Set(facts.map((f) => f.label.trim().toLowerCase()));
  const suggestions = FACT_LABEL_SUGGESTIONS.filter(
    (l) => !usedLabels.has(l.toLowerCase()),
  );

  const patch = (key: string, change: Partial<DraftFact>) =>
    onChange(facts.map((f) => (f.key === key ? { ...f, ...change } : f)));

  return (
    <fieldset className="adm-m-facts">
      <legend className="adm-label">Facts</legend>
      <p className="adm-hint">
        Each fact needs its own source URL. A member can be published only when
        every fact has one.
      </p>
      <datalist id={listId}>
        {FACT_LABEL_SUGGESTIONS.map((l) => (
          <option key={l} value={l} />
        ))}
      </datalist>

      {facts.length === 0 && <p className="adm-hint">No facts yet.</p>}

      <ul className="adm-m-fact-list">
        {facts.map((f, i) => {
          const err = errors[f.key] ?? {};
          const n = i + 1;
          const id = `${uid}-${f.key}`;
          const sourced = !!f.sourceUrl.trim();
          return (
            <li key={f.key} className="adm-m-fact">
              <div className="adm-row" style={{ minHeight: 0 }}>
                <span className="adm-label">Fact {n}</span>
                <span className="flex items-center gap-2">
                  <span
                    className={`adm-badge ${sourced ? "adm-badge-ok" : "adm-badge-warn"}`}
                  >
                    {sourced ? "Sourced" : "No source"}
                  </span>
                  <button
                    type="button"
                    className="adm-ibtn"
                    aria-label={`Remove fact ${n}`}
                    onClick={() =>
                      onChange(facts.filter((x) => x.key !== f.key))
                    }
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </span>
              </div>
              <div className="adm-m-fact-grid">
                <div className="adm-field">
                  <label className="adm-label" htmlFor={`${id}-label`}>
                    Label <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id={`${id}-label`}
                    className="adm-input"
                    list={listId}
                    value={f.label}
                    onChange={(e) => patch(f.key, { label: e.target.value })}
                    placeholder="Height"
                    aria-invalid={!!err.label}
                    aria-describedby={err.label ? `${id}-label-err` : undefined}
                  />
                  {err.label && (
                    <span id={`${id}-label-err`} className="adm-m-error">
                      {err.label}
                    </span>
                  )}
                </div>
                <div className="adm-field">
                  <label className="adm-label" htmlFor={`${id}-value`}>
                    Value <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id={`${id}-value`}
                    className="adm-input"
                    value={f.value}
                    onChange={(e) => patch(f.key, { value: e.target.value })}
                    placeholder="165 cm"
                    aria-invalid={!!err.value}
                    aria-describedby={err.value ? `${id}-value-err` : undefined}
                  />
                  {err.value && (
                    <span id={`${id}-value-err`} className="adm-m-error">
                      {err.value}
                    </span>
                  )}
                </div>
              </div>
              <div className="adm-field">
                <label className="adm-label" htmlFor={`${id}-src`}>
                  Source URL
                </label>
                <input
                  id={`${id}-src`}
                  className="adm-input"
                  type="url"
                  inputMode="url"
                  value={f.sourceUrl}
                  onChange={(e) => patch(f.key, { sourceUrl: e.target.value })}
                  placeholder="https://…"
                  aria-invalid={!!err.sourceUrl}
                  aria-describedby={err.sourceUrl ? `${id}-src-err` : undefined}
                />
                {err.sourceUrl && (
                  <span id={`${id}-src-err`} className="adm-m-error">
                    {err.sourceUrl}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="adm-btn"
          onClick={() => onChange([...facts, emptyFact()])}
        >
          Add fact
        </button>
        {suggestions.map((label) => (
          <button
            key={label}
            type="button"
            className="adm-chip adm-m-chipbtn"
            onClick={() => onChange([...facts, emptyFact(label)])}
          >
            + {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
