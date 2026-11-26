"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MediaPickerDialog } from "@/components/admin/members/MediaPickerDialog";
import {
  COLOR_RE,
  MEMBER_STATUSES,
  slugify,
  STATUS_LABEL,
  type MemberStatus,
} from "@/lib/members/admin-view";
import { themeGradient, type AdminAlbumSummary } from "@/lib/music/admin-view";
import { spotifyEmbedUrl, parseSpotifyUrl } from "@/lib/music/embed";
import {
  ALBUM_TYPE_LABEL,
  ALBUM_TYPES,
  type AlbumType,
} from "@/lib/music/types";
import type { DraftErrors, ReleaseDraft } from "./draft";
import { TrackList, type MemberOption } from "./TrackList";

type Props = {
  /** The saved release (list row), or null while creating a new one. */
  saved: AdminAlbumSummary | null;
  draft: ReleaseDraft;
  onChange: (next: ReleaseDraft) => void;
  errors: DraftErrors;
  /** Required-field errors appear (and fields become aria-invalid) only after the first failed save. */
  showErrors: boolean;
  dirty: boolean;
  busy: "save" | "delete" | null;
  /** A message from the server or the network for the last action. */
  error: string | null;
  /** Bumped by the parent when a save was refused, to move focus to the first invalid field. */
  focusTick: number;
  /** Shown above the form (the "discard changes?" prompt). */
  banner?: ReactNode;
  members: MemberOption[] | null;
  membersError: string | null;
  onRetryMembers: () => void;
  onSave: () => void;
  onDiscard: () => void;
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

const colorForPicker = (hex: string) =>
  COLOR_RE.test(hex.trim()) ? hex.trim() : "#000000";

/** The side editor. Controlled: the parent owns the draft, the saved copy and every request. */
export function ReleaseEditor({
  saved,
  draft,
  onChange,
  errors,
  showErrors,
  dirty,
  busy,
  error,
  focusTick,
  banner,
  members,
  membersError,
  onRetryMembers,
  onSave,
  onDiscard,
  onDelete,
}: Props) {
  const uid = useId();
  const rootRef = useRef<HTMLElement>(null);
  const [picking, setPicking] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (focusTick > 0)
      rootRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
  }, [focusTick]);

  const update = (patch: Partial<ReleaseDraft>) =>
    onChange({ ...draft, ...patch });
  const id = (name: string) => `${uid}-${name}`;
  // A missing required value only shows after a failed save; a value that is there but wrong shows at once.
  const shown = (value: string, message?: string) =>
    message && (showErrors || value.trim() !== "") ? message : undefined;

  const gradient = themeGradient(
    COLOR_RE.test(draft.themeFrom.trim()) ? draft.themeFrom.trim() : null,
    COLOR_RE.test(draft.themeTo.trim()) ? draft.themeTo.trim() : null,
  );
  const spotify = draft.spotifyUrl.trim()
    ? parseSpotifyUrl(draft.spotifyUrl)
    : null;
  const title = saved ? saved.title : "New release";
  const busyNow = busy !== null;
  const titleErr = shown(draft.title, errors.title);
  const slugErr = shown(draft.slug, errors.slug);
  const spotifyHint = spotify
    ? `Embeds the Spotify ${spotify.kind} at ${spotifyEmbedUrl(spotify)}`
    : "An open.spotify.com album or track link. Only this official player is embedded.";

  return (
    <section
      ref={rootRef}
      className="adm-card adm-m-editor adm-r-editor"
      aria-labelledby={id("title-h")}
    >
      {banner}

      <div className="flex items-center gap-3">
        <span
          className="adm-m-swatch adm-m-swatch-lg"
          style={{
            backgroundImage: draft.cover
              ? `url("${draft.cover.url}")`
              : (gradient ?? undefined),
          }}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <h2 id={id("title-h")} className="text-lg font-semibold break-words">
            {title}
          </h2>
          <span className="text-[13px] text-[var(--muted)]">
            {saved ? (
              <>
                {ALBUM_TYPE_LABEL[saved.albumType]} ·{" "}
                <span className="adm-mono">{saved.slug}</span>
              </>
            ) : (
              "Not saved yet"
            )}
          </span>
        </div>
        {dirty && <span className="adm-badge adm-badge-warn">Unsaved</span>}
      </div>

      <div className="adm-m-image">
        <span
          className="adm-thumb adm-ratio-sq adm-m-image-thumb"
          data-empty={draft.cover ? undefined : "true"}
        >
          {draft.cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- already served from the Blob CDN
            <img src={draft.cover.url} alt="Current cover" />
          ) : (
            "No cover"
          )}
        </span>
        <span className="flex flex-col gap-2">
          <span className="adm-label">Cover</span>
          <span className="flex flex-wrap gap-2">
            <button
              type="button"
              className="adm-btn"
              onClick={() => setPicking(true)}
            >
              {draft.cover ? "Change cover" : "Choose cover"}
            </button>
            {draft.cover && (
              <button
                type="button"
                className="adm-btn"
                onClick={() => update({ cover: null })}
              >
                Remove cover
              </button>
            )}
          </span>
          <span className="adm-hint">
            Official artwork only, with credit, from the Media library.
          </span>
        </span>
      </div>

      <Field id={id("title")} label="Title" required error={titleErr}>
        <input
          id={id("title")}
          className="adm-input"
          value={draft.title}
          onChange={(e) =>
            update({
              title: e.target.value,
              ...(draft.slugTouched ? {} : { slug: slugify(e.target.value) }),
            })
          }
          aria-invalid={!!titleErr}
          aria-describedby={describedBy(id("title"), false, titleErr)}
          autoComplete="off"
        />
      </Field>

      <Field
        id={id("slug")}
        label="Slug"
        required
        hint={
          saved
            ? "Changing the slug changes the address of the release."
            : "Filled in from the title until you edit it."
        }
        error={slugErr}
      >
        <input
          id={id("slug")}
          className="adm-input adm-mono"
          value={draft.slug}
          onChange={(e) => update({ slug: e.target.value, slugTouched: true })}
          aria-invalid={!!slugErr}
          aria-describedby={describedBy(id("slug"), true, slugErr)}
          autoComplete="off"
          spellCheck={false}
        />
      </Field>

      <div className="adm-grid-2">
        <Field id={id("type")} label="Type">
          <select
            id={id("type")}
            className="adm-input"
            value={draft.albumType}
            onChange={(e) => update({ albumType: e.target.value as AlbumType })}
          >
            {ALBUM_TYPES.map((t) => (
              <option key={t} value={t}>
                {ALBUM_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </Field>
        <Field
          id={id("date")}
          label="Release date"
          hint="Leave empty for a promotional single with no date."
          error={errors.releaseDate}
        >
          <input
            id={id("date")}
            className="adm-input"
            type="date"
            value={draft.releaseDate}
            onChange={(e) => update({ releaseDate: e.target.value })}
            aria-invalid={!!errors.releaseDate}
            aria-describedby={describedBy(id("date"), true, errors.releaseDate)}
          />
        </Field>
      </div>

      <Field
        id={id("status")}
        label="Status"
        hint="Only published releases appear on the live site."
      >
        <select
          id={id("status")}
          className="adm-input"
          value={draft.status}
          onChange={(e) => update({ status: e.target.value as MemberStatus })}
          aria-describedby={`${id("status")}-hint`}
        >
          {MEMBER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </Field>

      <Field
        id={id("spotify")}
        label="Spotify album URL"
        hint={errors.spotifyUrl ? undefined : spotifyHint}
        error={errors.spotifyUrl}
      >
        <input
          id={id("spotify")}
          className="adm-input"
          type="url"
          inputMode="url"
          value={draft.spotifyUrl}
          onChange={(e) => update({ spotifyUrl: e.target.value })}
          placeholder="https://open.spotify.com/album/…"
          aria-invalid={!!errors.spotifyUrl}
          aria-describedby={describedBy(
            id("spotify"),
            !errors.spotifyUrl,
            errors.spotifyUrl,
          )}
          autoComplete="off"
          spellCheck={false}
        />
      </Field>

      <Field id={id("desc")} label="Description">
        <textarea
          id={id("desc")}
          className="adm-input"
          rows={3}
          value={draft.description}
          onChange={(e) => update({ description: e.target.value })}
        />
      </Field>

      <fieldset className="adm-r-theme">
        <legend className="adm-label">Theme colors</legend>
        <p className="adm-hint">
          The release page fades from the first color to the second. Leave both
          empty for the default look.
        </p>
        <div className="adm-r-theme-inputs">
          {(
            [
              ["themeFrom", "From"],
              ["themeTo", "To"],
            ] as const
          ).map(([field, name]) => (
            <div key={field} className="adm-field">
              <label className="adm-label" htmlFor={id(field)}>
                {name} color
              </label>
              <div className="adm-m-color">
                <input
                  type="color"
                  aria-label={`${name} color picker`}
                  value={colorForPicker(draft[field])}
                  onChange={(e) =>
                    update({ [field]: e.target.value.toUpperCase() })
                  }
                />
                <input
                  id={id(field)}
                  className="adm-input adm-mono"
                  style={{ width: 128 }}
                  value={draft[field]}
                  onChange={(e) => update({ [field]: e.target.value })}
                  placeholder="#FFB3D1"
                  aria-invalid={!!errors[field]}
                  aria-describedby={
                    errors[field] ? id(`${field}-err`) : undefined
                  }
                  spellCheck={false}
                  autoComplete="off"
                />
              </div>
              {errors[field] && (
                <span id={id(`${field}-err`)} className="adm-m-error">
                  {errors[field]}
                </span>
              )}
            </div>
          ))}
        </div>
        <div
          className="adm-r-theme-preview"
          style={{ backgroundImage: gradient ?? undefined }}
          data-empty={gradient ? undefined : "true"}
          role="img"
          aria-label={
            gradient ? "Preview of the theme gradient" : "No theme colors set"
          }
        >
          {gradient ? null : "No theme colors"}
        </div>
      </fieldset>

      <fieldset className="adm-m-facts">
        <legend className="adm-label">Tracklist</legend>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`adm-badge ${draft.tracklistComplete ? "adm-badge-ok" : "adm-badge-warn"}`}
          >
            {draft.tracklistComplete
              ? "Checked against an official source"
              : "Unchecked"}
          </span>
          <span className="adm-mono text-xs text-[var(--muted)]">
            {draft.tracks.length}{" "}
            {draft.tracks.length === 1 ? "track" : "tracks"}
          </span>
        </div>
        <TrackList
          tracks={draft.tracks}
          onChange={(tracks) => update({ tracks })}
          errors={errors.tracks}
          showErrors={showErrors}
          members={members}
          membersError={membersError}
          onRetryMembers={onRetryMembers}
        />
        <label className="adm-check">
          <input
            type="checkbox"
            checked={draft.tracklistComplete}
            onChange={(e) => update({ tracklistComplete: e.target.checked })}
          />
          Tracklist is complete and checked
        </label>
      </fieldset>

      <div role="alert" className="adm-hint" style={{ color: "var(--bad)" }}>
        {error}
      </div>

      <div className="adm-m-actions">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={onSave}
          disabled={!dirty || busyNow}
          aria-busy={busy === "save"}
        >
          {busy === "save"
            ? "Saving…"
            : saved
              ? "Save changes"
              : "Create release"}
        </button>
        <button
          type="button"
          className="adm-btn"
          onClick={onDiscard}
          disabled={!dirty || busyNow}
        >
          Discard
        </button>
        <a
          className="adm-btn"
          href="/music"
          target="_blank"
          rel="noopener noreferrer"
        >
          Preview on site
        </a>
      </div>

      {saved && (
        <div className="adm-m-danger">
          {confirming ? (
            <>
              <span className="text-[13px]">
                Delete {saved.title} and its tracks? This can’t be undone.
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
                Delete release
              </button>
              {saved.status === "published" && (
                <span id={id("delete-hint")} className="adm-hint">
                  Archive a published release before deleting it.
                </span>
              )}
            </>
          )}
        </div>
      )}

      {picking && (
        <MediaPickerDialog
          title="Choose a cover"
          currentId={draft.cover?.id ?? null}
          onPick={(image) => update({ cover: image })}
          onClose={() => setPicking(false)}
        />
      )}
    </section>
  );
}
