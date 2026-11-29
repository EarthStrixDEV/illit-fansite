"use client";

import Link from "next/link";
import { useId, useMemo, useState, type ReactNode } from "react";
import {
  COORD_MAX,
  COORD_MIN,
  COORD_STEP,
  DESCRIPTION_MAX,
  LINK_TYPE_LABEL,
  NAME_MAX,
  NO_MODEL_HINT,
  SCALE_MAX,
  SCALE_MIN,
  SPOT_STATUSES,
  STATUS_LABEL,
  eventLabel,
  linkTarget,
  memberLabel,
  modelLabel,
  postLabel,
  type AdminSpot,
  type ModelOption,
  type SpotOptions,
} from "@/lib/city/admin-view";
import { LINK_TYPES } from "@/lib/city/types";
import type { CityDraft, CityErrors } from "./CityDraft";
import { CityMap } from "./CityMap";

type Props = {
  /** The saved spot, or null while creating a new one. */
  saved: AdminSpot | null;
  /** Every saved spot, for the map. */
  spots: AdminSpot[];
  options: SpotOptions;
  draft: CityDraft;
  onChange: (next: CityDraft) => void;
  errors: CityErrors;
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
        <span id={`${id}-err`} role="alert" className="adm-m-error">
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

const asPoint = (x: string, y: string) => {
  const px = x.trim() === "" ? NaN : Number(x);
  const py = y.trim() === "" ? NaN : Number(y);
  return Number.isFinite(px) && Number.isFinite(py) ? { x: px, y: py } : null;
};

/** Everything about one spot: place (with the map), looks, model, link and status. */
export function CitySpotEditor({
  saved,
  spots,
  options,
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
  const [confirming, setConfirming] = useState(false);
  const busyNow = busy !== null;
  const update = (patch: Partial<CityDraft>) =>
    onChange({ ...draft, ...patch });
  const title = saved ? "Edit spot" : "New spot";

  // A model that lost its license is no longer offered, but the spot still points at it: keep it selectable.
  const models = useMemo<ModelOption[]>(() => {
    const current = saved?.model;
    return current && !options.models.some((m) => m.id === current.id)
      ? [current, ...options.models]
      : options.models;
  }, [options.models, saved?.model]);

  const target = draft.linkType
    ? linkTarget({ linkType: draft.linkType, linkId: draft.linkId }, options)
    : undefined;
  const targetUnpublished = !!target && target.status !== "published";
  const pickedMember =
    draft.linkType === "member"
      ? options.members.find((m) => m.id === draft.linkId)
      : undefined;
  const point = asPoint(draft.posX, draft.posY);

  const number = (
    name: "posX" | "posY" | "posZ" | "scale",
    label: string,
    min: number,
    max: number,
    hint?: string,
  ) => (
    <Field id={id(name)} label={label} hint={hint} error={errors[name]}>
      <input
        id={id(name)}
        className="adm-input adm-mono"
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={COORD_STEP}
        value={draft[name]}
        onChange={(e) => update({ [name]: e.target.value })}
        aria-invalid={errors[name] ? true : undefined}
        aria-describedby={describedBy(id(name), hint, errors[name])}
      />
    </Field>
  );

  const colorValid = /^#[0-9A-Fa-f]{6}$/.test(draft.colorHex.trim());

  return (
    <section className="adm-pg-editor" aria-label={title}>
      <div className="adm-m-field-head">
        <h3 className="adm-pg-editor-title">{title}</h3>
        {dirty && (
          <span className="adm-badge adm-badge-warn" role="status">
            Unsaved changes
          </span>
        )}
      </div>
      {banner}

      <Field
        id={id("name")}
        label="Name *"
        hint={`Shown on the city tooltip. Up to ${NAME_MAX} characters.`}
        error={errors.name}
      >
        <input
          id={id("name")}
          className="adm-input"
          value={draft.name}
          onChange={(e) => update({ name: e.target.value })}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={describedBy(id("name"), true, errors.name)}
          autoComplete="off"
        />
      </Field>

      <Field
        id={id("description")}
        label="Description"
        hint={`Optional. Up to ${DESCRIPTION_MAX} characters.`}
        error={errors.description}
      >
        <textarea
          id={id("description")}
          className="adm-input"
          rows={2}
          value={draft.description}
          onChange={(e) => update({ description: e.target.value })}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={describedBy(
            id("description"),
            true,
            errors.description,
          )}
        />
      </Field>

      <div className="adm-city-place">
        <div className="adm-city-fields">
          {number("posX", "x (across)", COORD_MIN, COORD_MAX)}
          {number("posY", "y (down)", COORD_MIN, COORD_MAX)}
          {number(
            "posZ",
            "Height",
            COORD_MIN,
            COORD_MAX,
            "Above the ground. 0 sits on it.",
          )}
          {number(
            "scale",
            "Scale",
            SCALE_MIN,
            SCALE_MAX,
            "Sizes the model or building. 1 is normal.",
          )}
        </div>
        <div className="adm-city-mapbox">
          <CityMap
            spots={spots}
            editedId={saved?.id ?? null}
            point={point}
            disabled={busyNow}
            onPick={(x, y) => update({ posX: String(x), posY: String(y) })}
          />
          <span className="adm-hint">
            Click the map to set x and y, from {COORD_MIN} to {COORD_MAX}. The
            ring is this spot; green dots are published spots.
          </span>
        </div>
      </div>

      <Field
        id={id("color")}
        label="Color"
        hint={
          pickedMember
            ? `Optional. Left empty, this house takes ${pickedMember.name}’s color (${pickedMember.color}).`
            : "Optional, like #B8C8FF. Paints the plain building. A house linked to a member takes the member’s color when this is empty."
        }
        error={errors.colorHex}
      >
        <span className="adm-city-color">
          <input
            id={id("color")}
            className="adm-input adm-mono"
            value={draft.colorHex}
            onChange={(e) => update({ colorHex: e.target.value })}
            aria-invalid={errors.colorHex ? true : undefined}
            aria-describedby={describedBy(id("color"), true, errors.colorHex)}
            autoComplete="off"
            spellCheck={false}
            placeholder="#B8C8FF"
          />
          <input
            type="color"
            className="adm-city-swatch"
            aria-label="Pick a color"
            value={colorValid ? draft.colorHex.trim().toLowerCase() : "#b8c8ff"}
            onChange={(e) => update({ colorHex: e.target.value.toUpperCase() })}
          />
        </span>
      </Field>

      <Field
        id={id("model")}
        label="Model"
        hint={
          models.length === 0 ? (
            <>
              No licensed model yet. Upload a .glb in the{" "}
              <Link href="/admin/media">Media library</Link> and set its
              license, then pick it here. Until then the spot draws a plain
              building.
            </>
          ) : (
            "Only .glb files with a known license are listed. Upload new ones in the Media library."
          )
        }
        error={errors.modelId}
      >
        <select
          id={id("model")}
          className="adm-input"
          value={draft.modelId}
          onChange={(e) => update({ modelId: e.target.value })}
          aria-describedby={describedBy(id("model"), true, errors.modelId)}
        >
          <option value="">{NO_MODEL_HINT}</option>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {modelLabel(m)}
              {m.license === "todo" ? " (no license)" : ""}
            </option>
          ))}
        </select>
      </Field>

      <div className="adm-grid-2">
        <Field id={id("link-type")} label="Link">
          <select
            id={id("link-type")}
            className="adm-input"
            value={draft.linkType}
            onChange={(e) =>
              update({
                linkType: e.target.value as CityDraft["linkType"],
                linkId: "",
              })
            }
          >
            <option value="">None</option>
            {LINK_TYPES.map((t) => (
              <option key={t} value={t}>
                {LINK_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </Field>

        {draft.linkType === "url" ? (
          <Field
            id={id("link-url")}
            label="Link address"
            hint="A page on this site like /music, or a full https:// link."
            error={errors.linkUrl}
          >
            <input
              id={id("link-url")}
              className="adm-input adm-mono"
              value={draft.linkUrl}
              onChange={(e) => update({ linkUrl: e.target.value })}
              aria-invalid={errors.linkUrl ? true : undefined}
              aria-describedby={describedBy(
                id("link-url"),
                true,
                errors.linkUrl,
              )}
              autoComplete="off"
              spellCheck={false}
              inputMode="url"
            />
          </Field>
        ) : draft.linkType ? (
          <Field
            id={id("link-id")}
            label={LINK_TYPE_LABEL[draft.linkType]}
            hint={
              targetUnpublished
                ? "This is still a draft, so the live city leaves the link out until it is published."
                : undefined
            }
            error={errors.linkId}
          >
            <select
              id={id("link-id")}
              className="adm-input"
              value={draft.linkId}
              onChange={(e) => update({ linkId: e.target.value })}
              aria-invalid={errors.linkId ? true : undefined}
              aria-describedby={describedBy(
                id("link-id"),
                targetUnpublished,
                errors.linkId,
              )}
            >
              <option value="">Choose…</option>
              {draft.linkType === "member" &&
                options.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {memberLabel(m)}
                  </option>
                ))}
              {draft.linkType === "event" &&
                options.events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {eventLabel(e)}
                  </option>
                ))}
              {draft.linkType === "post" &&
                options.posts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {postLabel(p)}
                  </option>
                ))}
            </select>
          </Field>
        ) : (
          <p className="adm-hint self-end">
            No link: the tooltip shows the name and description only.
          </p>
        )}
      </div>

      <Field
        id={id("status")}
        label="Status"
        hint="A spot shows in the city only while it is published. A published spot with a link needs a valid target."
        error={errors.status}
      >
        <select
          id={id("status")}
          className="adm-input"
          value={draft.status}
          onChange={(e) =>
            update({ status: e.target.value as CityDraft["status"] })
          }
          aria-describedby={`${id("status")}-hint`}
        >
          {SPOT_STATUSES.map((s) => (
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
          {busy === "save" ? "Saving…" : saved ? "Save spot" : "Create spot"}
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
                Delete this spot? This can’t be undone.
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
              Delete spot
            </button>
          )}
        </div>
      )}
    </section>
  );
}
