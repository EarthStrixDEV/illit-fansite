"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MediaPickerDialog } from "@/components/admin/members/MediaPickerDialog";
import { MEMBER_STATUSES, STATUS_LABEL } from "@/lib/members/admin-view";
import type { AdminEvent } from "@/lib/schedule/admin-view";
import {
  EVENT_TYPE_LABEL,
  EVENT_TYPES,
  VENUE_TIMEZONES,
  type EventType,
} from "@/lib/schedule/types";
import { formatKstAndBangkok } from "@/lib/time";
import {
  firstShow,
  newDateRow,
  type DraftErrors,
  type EventDraft,
  type Missing,
} from "./draft";

type Props = {
  /** The saved event (list row), or null while creating a new one. */
  saved: AdminEvent | null;
  draft: EventDraft;
  onChange: (next: EventDraft) => void;
  missing: Missing;
  errors: DraftErrors;
  dirty: boolean;
  busy: "save" | "delete" | null;
  /** A message from the server or the network for the last action. */
  error: string | null;
  /** Shown above the form (the "discard changes?" prompt). */
  banner?: ReactNode;
  onSave: () => void;
  onClose: () => void;
  onDelete: () => void;
};

function Field({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="adm-field">
      <label className="adm-label" htmlFor={id}>
        {label}
        {required ? " *" : ""}
      </label>
      {children}
      {hint ? (
        <span id={`${id}-hint`} className="adm-hint">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-err`} className="adm-m-error">
          {error}
        </span>
      ) : null}
    </div>
  );
}

const describedBy = (id: string, hint: unknown, error: unknown) =>
  [hint ? `${id}-hint` : "", error ? `${id}-err` : ""]
    .filter(Boolean)
    .join(" ") || undefined;

/** The side editor. Controlled: the parent owns the draft, the saved copy and every request. */
export function EventEditor({
  saved,
  draft,
  onChange,
  missing,
  errors,
  dirty,
  busy,
  error,
  banner,
  onSave,
  onClose,
  onDelete,
}: Props) {
  const uid = useId();
  const datesRef = useRef<HTMLDivElement>(null);
  const [picking, setPicking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  /** Set when a date row was added, so focus can move into it once it exists. */
  const focusNewDate = useRef(false);

  useEffect(() => {
    if (!focusNewDate.current) return;
    focusNewDate.current = false;
    const inputs = datesRef.current?.querySelectorAll("input");
    inputs?.[inputs.length - 1]?.focus();
  });

  const update = (patch: Partial<EventDraft>) =>
    onChange({ ...draft, ...patch });
  const id = (name: string) => `${uid}-${name}`;
  const busyNow = busy !== null;
  const blocked = missing.length > 0 || errors.any;

  // A required field that is still empty is outlined (and named in the notice); it is not an error message.
  const need = (field: string, value: string) =>
    missing.includes(field) && value.trim() === "";

  const zones: readonly string[] = (
    VENUE_TIMEZONES as readonly string[]
  ).includes(draft.timezone)
    ? VENUE_TIMEZONES
    : [draft.timezone, ...VENUE_TIMEZONES];

  const first = firstShow(draft);
  const preview = first ? formatKstAndBangkok(first).label : null;
  const onlyOneDate = draft.dates.length === 1;
  const noDate = missing.includes("a show date");

  return (
    <section
      className="adm-card adm-m-editor adm-s-editor"
      aria-labelledby={id("title-h")}
    >
      {banner}

      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 id={id("title-h")} className="text-lg font-semibold break-words">
            {saved ? "Edit event" : "New event"}
          </h2>
          {saved && (
            <span className="text-[13px] text-[var(--muted)]">
              {saved.title}
            </span>
          )}
        </div>
        {dirty && <span className="adm-badge adm-badge-warn">Unsaved</span>}
        <button
          type="button"
          className="adm-ibtn"
          aria-label="Close form"
          onClick={onClose}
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
      </div>

      <Field id={id("name")} label="Event name" required>
        <input
          id={id("name")}
          className="adm-input"
          value={draft.title}
          onChange={(e) => update({ title: e.target.value })}
          placeholder="e.g. tour or fan meeting title"
          data-need={need("event name", draft.title) || undefined}
          autoComplete="off"
        />
      </Field>

      <div className="adm-grid-2">
        <Field id={id("type")} label="Type">
          <select
            id={id("type")}
            className="adm-input"
            value={draft.eventType}
            onChange={(e) => update({ eventType: e.target.value as EventType })}
          >
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {EVENT_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </Field>
        <Field id={id("city")} label="City" required>
          <input
            id={id("city")}
            className="adm-input"
            value={draft.city}
            onChange={(e) => update({ city: e.target.value })}
            data-need={need("city", draft.city) || undefined}
            autoComplete="off"
          />
        </Field>
        <Field id={id("venue")} label="Venue" required>
          <input
            id={id("venue")}
            className="adm-input"
            value={draft.venue}
            onChange={(e) => update({ venue: e.target.value })}
            data-need={need("venue", draft.venue) || undefined}
            autoComplete="off"
          />
        </Field>
        <Field id={id("country")} label="Country">
          <input
            id={id("country")}
            className="adm-input"
            value={draft.country}
            onChange={(e) => update({ country: e.target.value })}
            autoComplete="off"
          />
        </Field>
      </div>

      <fieldset className="adm-m-facts">
        <legend className="adm-label">Show dates *</legend>
        <div ref={datesRef} className="adm-s-dates">
          {draft.dates.map((row, i) => {
            const err = errors.dates[row.key];
            return (
              <div key={row.key} className="flex flex-col gap-1">
                <div className="flex gap-2">
                  <input
                    className="adm-input"
                    type="date"
                    value={row.value}
                    onChange={(e) =>
                      update({
                        dates: draft.dates.map((r) =>
                          r.key === row.key
                            ? { ...r, value: e.target.value }
                            : r,
                        ),
                      })
                    }
                    aria-label={`Show date ${i + 1}`}
                    aria-invalid={!!err}
                    aria-describedby={err ? `${row.key}-err` : undefined}
                    data-need={
                      noDate && row.value.trim() === "" ? true : undefined
                    }
                  />
                  <button
                    type="button"
                    className="adm-ibtn"
                    aria-label={`Remove date ${i + 1}`}
                    disabled={onlyOneDate}
                    onClick={() =>
                      update({
                        dates: draft.dates.filter((r) => r.key !== row.key),
                      })
                    }
                  >
                    <svg
                      width="14"
                      height="14"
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
                </div>
                {err && (
                  <span id={`${row.key}-err`} className="adm-m-error">
                    {err}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <span>
          <button
            type="button"
            className="adm-btn"
            onClick={() => {
              update({ dates: [...draft.dates, newDateRow()] });
              focusNewDate.current = true;
            }}
          >
            Add another date
          </button>
        </span>
      </fieldset>

      <div className="adm-grid-2">
        <Field
          id={id("time")}
          label="Start time"
          required={!draft.timeUnknown}
          error={errors.startTime}
        >
          <input
            id={id("time")}
            className="adm-input"
            type="time"
            value={draft.startTime}
            onChange={(e) => update({ startTime: e.target.value })}
            disabled={draft.timeUnknown}
            aria-invalid={!!errors.startTime}
            aria-describedby={describedBy(id("time"), false, errors.startTime)}
            data-need={
              (!draft.timeUnknown && need("start time", draft.startTime)) ||
              undefined
            }
          />
          <label className="adm-check">
            <input
              type="checkbox"
              checked={draft.timeUnknown}
              onChange={(e) => update({ timeUnknown: e.target.checked })}
            />
            Start time not known yet
          </label>
        </Field>
        <Field id={id("zone")} label="Venue timezone">
          <select
            id={id("zone")}
            className="adm-input"
            value={draft.timezone}
            onChange={(e) => update({ timezone: e.target.value })}
          >
            {zones.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <p className="adm-s-preview" aria-live="polite">
        {preview ? (
          <>
            <span className="adm-label">First show</span>{" "}
            <span className="adm-mono">{preview}</span>
          </>
        ) : draft.timeUnknown ? (
          "The site will show the date only, with “Time to be announced”."
        ) : (
          "Enter a show date and start time to see the Korea and Thailand times."
        )}
      </p>

      <Field id={id("ticket")} label="Ticket link" error={errors.ticketUrl}>
        <input
          id={id("ticket")}
          className="adm-input"
          type="url"
          inputMode="url"
          value={draft.ticketUrl}
          onChange={(e) => update({ ticketUrl: e.target.value })}
          placeholder="https://…"
          aria-invalid={!!errors.ticketUrl}
          aria-describedby={describedBy(id("ticket"), false, errors.ticketUrl)}
          autoComplete="off"
          spellCheck={false}
        />
      </Field>

      <Field
        id={id("source")}
        label="Official source link"
        required
        hint={
          errors.sourceUrl
            ? undefined
            : "The site shows times in Korea and Thailand time, converted from the venue timezone."
        }
        error={errors.sourceUrl}
      >
        <input
          id={id("source")}
          className="adm-input"
          type="url"
          inputMode="url"
          value={draft.sourceUrl}
          onChange={(e) => update({ sourceUrl: e.target.value })}
          placeholder="Agency notice or official social post"
          aria-invalid={!!errors.sourceUrl}
          aria-describedby={describedBy(
            id("source"),
            !errors.sourceUrl,
            errors.sourceUrl,
          )}
          data-need={need("official source link", draft.sourceUrl) || undefined}
          autoComplete="off"
          spellCheck={false}
        />
      </Field>

      <div className="adm-m-image">
        <span
          className="adm-thumb adm-ratio-tall adm-m-image-thumb"
          data-empty={draft.poster ? undefined : "true"}
        >
          {draft.poster ? (
            // eslint-disable-next-line @next/next/no-img-element -- already served from the Blob CDN
            <img src={draft.poster.url} alt="Current poster" />
          ) : (
            "No poster"
          )}
        </span>
        <span className="flex flex-col gap-2">
          <span className="adm-label">Poster</span>
          <span className="flex flex-wrap gap-2">
            <button
              type="button"
              className="adm-btn"
              onClick={() => setPicking(true)}
            >
              {draft.poster ? "Change poster" : "Choose poster"}
            </button>
            {draft.poster && (
              <button
                type="button"
                className="adm-btn"
                onClick={() => update({ poster: null })}
              >
                Remove poster
              </button>
            )}
          </span>
          <span className="adm-hint">
            Official artwork only, with credit, from the Media library.
          </span>
        </span>
      </div>

      <div className="adm-grid-2">
        <Field
          id={id("status")}
          label="Status"
          hint="Only published events appear on the live site."
        >
          <select
            id={id("status")}
            className="adm-input"
            value={draft.status}
            onChange={(e) =>
              update({ status: e.target.value as EventDraft["status"] })
            }
            aria-describedby={`${id("status")}-hint`}
          >
            {MEMBER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <div className="adm-field">
          <span className="adm-label">Cancelled</span>
          <label className="adm-check">
            <input
              type="checkbox"
              checked={draft.isCancelled}
              onChange={(e) => update({ isCancelled: e.target.checked })}
            />
            This event is cancelled
          </label>
        </div>
      </div>

      {missing.length > 0 && (
        <div className="adm-badge adm-badge-warn adm-s-missing" role="status">
          Still needed: {missing.join(", ")}
        </div>
      )}

      <div role="alert" className="adm-hint" style={{ color: "var(--bad)" }}>
        {error}
      </div>

      <div className="adm-m-actions">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={onSave}
          disabled={!dirty || blocked || busyNow}
          aria-busy={busy === "save"}
        >
          {busy === "save" ? "Saving…" : "Save event"}
        </button>
        <button
          type="button"
          className="adm-btn"
          onClick={onClose}
          disabled={busyNow}
        >
          Cancel
        </button>
      </div>

      {saved && (
        <div className="adm-m-danger">
          {confirming ? (
            <>
              <span className="text-[13px]">
                Delete {saved.title} ({saved.city || "no city"}) and its show
                dates? This can’t be undone.
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="adm-btn adm-btn-danger"
                  onClick={onDelete}
                  disabled={busyNow}
                  aria-busy={busy === "delete"}
                >
                  {busy === "delete" ? "Deleting…" : "Yes, delete"}
                </button>
                <button
                  type="button"
                  className="adm-btn"
                  onClick={() => setConfirming(false)}
                  disabled={busyNow}
                >
                  Keep
                </button>
              </span>
            </>
          ) : (
            <>
              <button
                type="button"
                className="adm-btn adm-btn-danger"
                onClick={() => setConfirming(true)}
                disabled={saved.status === "published" || busyNow}
                aria-describedby={
                  saved.status === "published" ? id("delete-hint") : undefined
                }
              >
                Delete event
              </button>
              {saved.status === "published" && (
                <span id={id("delete-hint")} className="adm-hint">
                  Archive a published event before deleting it.
                </span>
              )}
            </>
          )}
        </div>
      )}

      {picking && (
        <MediaPickerDialog
          title="Choose a poster"
          currentId={draft.poster?.id ?? null}
          onPick={(image) => update({ poster: image })}
          onClose={() => setPicking(false)}
        />
      )}
    </section>
  );
}
