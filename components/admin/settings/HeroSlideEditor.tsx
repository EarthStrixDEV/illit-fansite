"use client";

import { useId, useState, type ReactNode } from "react";
import { fromLocalInput } from "@/lib/blog/admin-view";
import {
  CTA_LABEL_MAX,
  HEADLINE_MAX,
  HERO_STATUSES,
  SUBLINE_MAX,
  slideState,
  STATE_LABEL,
  STATE_TONE,
  type AdminSlide,
} from "@/lib/hero/admin-view";
import { STATUS_LABEL } from "@/lib/members/admin-view";
import { formatKstAndBangkok } from "@/lib/time";
import type { HeroDraft, HeroErrors } from "./HeroDraft";
import { HeroImagePicker } from "./HeroImagePicker";

type Props = {
  /** The saved slide, or null while creating a new one. */
  saved: AdminSlide | null;
  draft: HeroDraft;
  onChange: (next: HeroDraft) => void;
  errors: HeroErrors;
  dirty: boolean;
  busy: "save" | "delete" | null;
  /** A message from the server or the network for the last action. */
  error: string | null;
  /** Shown above the form (the "discard changes?" prompt). */
  banner?: ReactNode;
  onSave: () => void;
  onDiscard: () => void;
  onClose: () => void;
  onDelete: () => void;
};

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="adm-field">
      <label className="adm-label" htmlFor={id}>
        {label}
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

/** The picked time in Seoul and Bangkok, or what to do while it is blank. */
const timeHint = (local: string, blank: string): string => {
  const iso = fromLocalInput(local);
  return iso ? formatKstAndBangkok(iso).label : blank;
};

/** Image, text, button, show window and status of one hero slide. */
export function HeroSlideEditor({
  saved,
  draft,
  onChange,
  errors,
  dirty,
  busy,
  error,
  banner,
  onSave,
  onDiscard,
  onClose,
  onDelete,
}: Props) {
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;
  const [picking, setPicking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const busyNow = busy !== null;
  const update = (patch: Partial<HeroDraft>) =>
    onChange({ ...draft, ...patch });
  const state = saved ? slideState(saved) : null;
  const title = saved?.headline?.trim() || (saved ? "Slide" : "New slide");

  return (
    <section
      className="adm-pg-editor"
      aria-label={saved ? `Edit ${title}` : "New slide"}
    >
      <div className="adm-m-field-head">
        <h3 className="adm-pg-editor-title">{title}</h3>
        <span className="flex flex-wrap items-center gap-2">
          {state && (
            <span className={`adm-badge adm-badge-${STATE_TONE[state]}`}>
              {STATE_LABEL[state]}
            </span>
          )}
          {dirty && (
            <span className="adm-badge adm-badge-warn" role="status">
              Unsaved changes
            </span>
          )}
        </span>
      </div>

      {banner}

      <div className="adm-m-image">
        <span
          className="adm-thumb adm-ratio-wide adm-m-image-thumb"
          data-empty={draft.image ? undefined : "true"}
        >
          {draft.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- already served from the Blob CDN
            <img src={draft.image.url} alt={draft.image.alt ?? ""} />
          ) : (
            "No image"
          )}
        </span>
        <span className="flex flex-col gap-2">
          <span className="adm-label">Image *</span>
          <span className="flex flex-wrap gap-2">
            <button
              type="button"
              className="adm-btn"
              onClick={() => setPicking(true)}
              disabled={busyNow}
            >
              {draft.image ? "Change image" : "Choose image"}
            </button>
          </span>
          <span className="adm-hint">
            {draft.image
              ? `Credit: ${draft.image.credit} · License: ${draft.image.license} · ${draft.image.alt?.trim() ? "Alt text set" : "No alt text"}`
              : "From the Media library, images with a known license only."}
          </span>
          {errors.image && (
            <span role="alert" className="adm-m-error">
              {errors.image}
            </span>
          )}
        </span>
      </div>

      <Field
        id={id("headline")}
        label="Headline"
        hint={`Optional, up to ${HEADLINE_MAX} characters.`}
        error={errors.headline}
      >
        <input
          id={id("headline")}
          className="adm-input"
          value={draft.headline}
          onChange={(e) => update({ headline: e.target.value })}
          aria-invalid={errors.headline ? true : undefined}
          aria-describedby={describedBy(id("headline"), true, errors.headline)}
          autoComplete="off"
        />
      </Field>

      <Field
        id={id("subline")}
        label="Subline"
        hint={`Optional, up to ${SUBLINE_MAX} characters.`}
        error={errors.subline}
      >
        <textarea
          id={id("subline")}
          className="adm-input"
          rows={2}
          value={draft.subline}
          onChange={(e) => update({ subline: e.target.value })}
          aria-invalid={errors.subline ? true : undefined}
          aria-describedby={describedBy(id("subline"), true, errors.subline)}
        />
      </Field>

      <div className="adm-grid-2">
        <Field
          id={id("cta-label")}
          label="Button text"
          hint={`Up to ${CTA_LABEL_MAX} characters. Needs a link.`}
          error={errors.ctaLabel}
        >
          <input
            id={id("cta-label")}
            className="adm-input"
            value={draft.ctaLabel}
            onChange={(e) => update({ ctaLabel: e.target.value })}
            aria-invalid={errors.ctaLabel ? true : undefined}
            aria-describedby={describedBy(
              id("cta-label"),
              true,
              errors.ctaLabel,
            )}
            autoComplete="off"
          />
        </Field>
        <Field
          id={id("cta-url")}
          label="Button link"
          hint="A page on this site like /music, or a full https:// link."
          error={errors.ctaUrl}
        >
          <input
            id={id("cta-url")}
            className="adm-input adm-mono"
            value={draft.ctaUrl}
            onChange={(e) => update({ ctaUrl: e.target.value })}
            aria-invalid={errors.ctaUrl ? true : undefined}
            aria-describedby={describedBy(id("cta-url"), true, errors.ctaUrl)}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
      </div>

      <div className="adm-grid-2">
        <Field
          id={id("from")}
          label="Show from (Bangkok time)"
          hint={timeHint(draft.showFrom, "Blank: no start, shows right away.")}
          error={errors.showFrom}
        >
          <input
            id={id("from")}
            className="adm-input"
            type="datetime-local"
            value={draft.showFrom}
            onChange={(e) => update({ showFrom: e.target.value })}
            aria-invalid={errors.showFrom ? true : undefined}
            aria-describedby={describedBy(id("from"), true, errors.showFrom)}
          />
        </Field>
        <Field
          id={id("until")}
          label="Show until (Bangkok time)"
          hint={timeHint(draft.showUntil, "Blank: never expires.")}
          error={errors.showUntil}
        >
          <input
            id={id("until")}
            className="adm-input"
            type="datetime-local"
            value={draft.showUntil}
            onChange={(e) => update({ showUntil: e.target.value })}
            aria-invalid={errors.showUntil ? true : undefined}
            aria-describedby={describedBy(id("until"), true, errors.showUntil)}
          />
        </Field>
      </div>

      <Field
        id={id("status")}
        label="Status"
        hint="A slide shows on the home page only while it is published and inside its show window."
      >
        <select
          id={id("status")}
          className="adm-input"
          value={draft.status}
          onChange={(e) =>
            update({ status: e.target.value as HeroDraft["status"] })
          }
          aria-describedby={`${id("status")}-hint`}
        >
          {HERO_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </Field>

      <div role="alert" className="adm-hint" style={{ color: "var(--bad)" }}>
        {error}
      </div>

      <div className="adm-m-actions">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={onSave}
          disabled={!dirty || errors.any || busyNow}
          aria-busy={busy === "save"}
        >
          {busy === "save" ? "Saving…" : saved ? "Save slide" : "Create slide"}
        </button>
        <button
          type="button"
          className="adm-btn"
          onClick={onDiscard}
          disabled={!dirty || busyNow}
        >
          Discard changes
        </button>
        <button
          type="button"
          className="adm-btn"
          onClick={onClose}
          disabled={busyNow}
        >
          Close
        </button>
      </div>

      {saved && (
        <div className="adm-m-danger">
          {confirming ? (
            <>
              <span className="text-[13px]">
                Delete this slide? This can’t be undone.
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
            <button
              type="button"
              className="adm-btn adm-btn-danger"
              onClick={() => setConfirming(true)}
              disabled={busyNow}
            >
              Delete slide
            </button>
          )}
        </div>
      )}

      {picking && (
        <HeroImagePicker
          currentId={draft.image?.id ?? null}
          onPick={(image) => update({ image })}
          onClose={() => setPicking(false)}
        />
      )}
    </section>
  );
}
