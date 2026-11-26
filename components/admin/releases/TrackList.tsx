"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useId } from "react";
import { parseSpotifyUrl, parseYouTubeUrl } from "@/lib/music/embed";
import {
  emptyTrack,
  toggleLead,
  type TrackDraft,
  type TrackErrors,
} from "./draft";

/** A member that can be put on a track. */
export type MemberOption = { id: string; stageName: string; colorHex: string };

type Props = {
  tracks: TrackDraft[];
  onChange: (tracks: TrackDraft[]) => void;
  /** By track key. Required-field errors only count once `showErrors` is on; URL and duration errors always do. */
  errors: Record<string, TrackErrors>;
  showErrors: boolean;
  /** Null while loading or when the list could not be loaded. */
  members: MemberOption[] | null;
  membersError: string | null;
  onRetryMembers: () => void;
};

const Icon = ({ path, fill }: { path: string; fill?: boolean }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill={fill ? "currentColor" : "none"}
    stroke={fill ? "none" : "currentColor"}
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={path} />
  </svg>
);
const UP = "M6 15l6-6 6 6";
const DOWN = "M6 9l6 6 6-6";
const CLOSE = "M6 6l12 12M18 6L6 18";

/** Shown under a link field: what the player will embed, so a wrong paste is obvious. */
function embedNote(kind: "spotify" | "youtube", value: string) {
  if (kind === "spotify") {
    const ref = parseSpotifyUrl(value);
    return ref ? `Embeds the Spotify ${ref.kind} ${ref.id}` : null;
  }
  const id = parseYouTubeUrl(value);
  return id ? `Embeds the YouTube video ${id}` : null;
}

function Row({
  track,
  index,
  count,
  errors,
  showErrors,
  members,
  membersError,
  onRetryMembers,
  onPatch,
  onLead,
  onMoveBy,
  onRemove,
}: {
  track: TrackDraft;
  index: number;
  count: number;
  errors: TrackErrors;
  showErrors: boolean;
  members: MemberOption[] | null;
  membersError: string | null;
  onRetryMembers: () => void;
  onPatch: (change: Partial<TrackDraft>) => void;
  onLead: () => void;
  onMoveBy: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const uid = useId();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: track.key });
  const n = index + 1;
  const label = track.title.trim() || `track ${n}`;
  const titleError =
    errors.title && (showErrors || track.title.trim())
      ? errors.title
      : undefined;
  const id = (name: string) => `${uid}-${name}`;

  const toggleMember = (memberId: string, on: boolean) =>
    onPatch({
      memberIds: on
        ? [...track.memberIds, memberId]
        : track.memberIds.filter((m) => m !== memberId),
    });

  return (
    <li
      ref={setNodeRef}
      className={`adm-m-fact adm-r-track${isDragging ? " adm-r-track-drag" : ""}`}
      data-track={n}
      style={{
        transform: CSS.Transform.toString(transform && { ...transform, x: 0 }),
        transition,
      }}
    >
      <div className="adm-row" style={{ minHeight: 0 }}>
        <span className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            ref={setActivatorNodeRef}
            className="adm-ibtn adm-m-handle"
            aria-label={`Drag ${label} to reorder`}
            {...attributes}
            {...listeners}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <circle cx="9" cy="6" r="1.6" />
              <circle cx="15" cy="6" r="1.6" />
              <circle cx="9" cy="12" r="1.6" />
              <circle cx="15" cy="12" r="1.6" />
              <circle cx="9" cy="18" r="1.6" />
              <circle cx="15" cy="18" r="1.6" />
            </svg>
          </button>
          <span className="adm-label whitespace-nowrap">Track {n}</span>
          {track.isTitleTrack && (
            <span className="adm-badge adm-badge-acc">Lead single</span>
          )}
        </span>
        <span className="flex items-center gap-1">
          <button
            type="button"
            className="adm-ibtn"
            aria-label={`Move ${label} up`}
            disabled={index === 0}
            onClick={() => onMoveBy(-1)}
          >
            <Icon path={UP} />
          </button>
          <button
            type="button"
            className="adm-ibtn"
            aria-label={`Move ${label} down`}
            disabled={index === count - 1}
            onClick={() => onMoveBy(1)}
          >
            <Icon path={DOWN} />
          </button>
          <button
            type="button"
            className="adm-ibtn"
            aria-label={`Remove ${label}`}
            onClick={onRemove}
          >
            <Icon path={CLOSE} />
          </button>
        </span>
      </div>

      <div className="adm-r-track-grid">
        <div className="adm-field" style={{ gridColumn: "1 / -1" }}>
          <label className="adm-label" htmlFor={id("title")}>
            Title <span aria-hidden="true">*</span>
          </label>
          <input
            id={id("title")}
            className="adm-input"
            value={track.title}
            onChange={(e) => onPatch({ title: e.target.value })}
            aria-label={`Track ${n} title`}
            aria-invalid={!!titleError}
            aria-describedby={titleError ? id("title-err") : undefined}
            autoComplete="off"
          />
          {titleError && (
            <span id={id("title-err")} className="adm-m-error">
              {titleError}
            </span>
          )}
        </div>

        <div className="adm-field">
          <label className="adm-label" htmlFor={id("dur")}>
            Duration
          </label>
          <input
            id={id("dur")}
            className="adm-input adm-mono"
            value={track.duration}
            onChange={(e) => onPatch({ duration: e.target.value })}
            placeholder="–:––"
            inputMode="numeric"
            aria-label={`Track ${n} duration`}
            aria-invalid={!!errors.duration}
            aria-describedby={errors.duration ? id("dur-err") : id("dur-hint")}
            autoComplete="off"
            spellCheck={false}
          />
          {errors.duration ? (
            <span id={id("dur-err")} className="adm-m-error">
              {errors.duration}
            </span>
          ) : (
            <span id={id("dur-hint")} className="adm-hint">
              m:ss. Leave empty until checked.
            </span>
          )}
        </div>

        <label className="adm-check adm-r-lead">
          <input
            type="checkbox"
            checked={track.isTitleTrack}
            onChange={onLead}
          />
          <span>
            Lead single
            <span className="adm-hint block">Only one track per release.</span>
          </span>
        </label>

        {(
          [
            [
              "spotifyUrl",
              "Spotify link",
              "spotify",
              "https://open.spotify.com/track/…",
            ],
            [
              "youtubeUrl",
              "YouTube link",
              "youtube",
              "https://www.youtube.com/watch?v=…",
            ],
          ] as const
        ).map(([field, name, kind, placeholder]) => {
          const value = track[field];
          const err = errors[field];
          const note = value.trim() && !err ? embedNote(kind, value) : null;
          return (
            <div
              key={field}
              className="adm-field"
              style={{ gridColumn: "1 / -1" }}
            >
              <label className="adm-label" htmlFor={id(field)}>
                {name}
              </label>
              <input
                id={id(field)}
                className="adm-input"
                type="url"
                inputMode="url"
                value={value}
                onChange={(e) => onPatch({ [field]: e.target.value })}
                placeholder={placeholder}
                aria-label={`Track ${n} ${name.toLowerCase()}`}
                aria-invalid={!!err}
                aria-describedby={err || note ? id(`${field}-msg`) : undefined}
                autoComplete="off"
                spellCheck={false}
              />
              {(err || note) && (
                <span
                  id={id(`${field}-msg`)}
                  className={err ? "adm-m-error" : "adm-hint"}
                >
                  {err ?? note}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <fieldset className="adm-r-members">
        <legend className="adm-label">Members on this track</legend>
        {members === null ? (
          membersError ? (
            <p className="adm-hint">
              <span style={{ color: "var(--bad)" }}>{membersError}</span>{" "}
              <button
                type="button"
                className="adm-btn"
                onClick={onRetryMembers}
              >
                Try again
              </button>
            </p>
          ) : (
            <p className="adm-hint">Loading members…</p>
          )
        ) : members.length === 0 ? (
          <p className="adm-hint">No published or draft members yet.</p>
        ) : (
          <div className="adm-r-member-list">
            {members.map((m) => (
              <label key={m.id} className="adm-check adm-r-member">
                <input
                  type="checkbox"
                  checked={track.memberIds.includes(m.id)}
                  onChange={(e) => toggleMember(m.id, e.target.checked)}
                />
                <span
                  className="adm-r-dot"
                  style={{ backgroundColor: m.colorHex }}
                  aria-hidden="true"
                />
                {m.stageName}
              </label>
            ))}
          </div>
        )}
      </fieldset>
    </li>
  );
}

/**
 * The tracklist: one card per track. Reorder with the drag handle (pointer or keyboard: Space, arrows,
 * Space) or the Move up / Move down buttons. Track numbers are the order shown; the server numbers them 1..n on save.
 */
export function TrackList({
  tracks,
  onChange,
  errors,
  showErrors,
  members,
  membersError,
  onRetryMembers,
}: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const patch = (key: string, change: Partial<TrackDraft>) =>
    onChange(tracks.map((t) => (t.key === key ? { ...t, ...change } : t)));
  const moveBy = (from: number, delta: -1 | 1) => {
    const to = from + delta;
    if (to >= 0 && to < tracks.length) onChange(arrayMove(tracks, from, to));
  };

  const name = (id: unknown) =>
    tracks.find((t) => t.key === id)?.title.trim() || "track";
  const place = (id: unknown) =>
    `position ${tracks.findIndex((t) => t.key === id) + 1} of ${tracks.length}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Picked up ${name(active.id)}, at ${place(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${name(active.id)} is over ${place(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${name(active.id)} was moved to ${place(over.id)}.`
        : `${name(active.id)} was dropped.`,
    onDragCancel: ({ active }) => `Moving ${name(active.id)} was cancelled.`,
  };

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = tracks.findIndex((t) => t.key === active.id);
    const to = tracks.findIndex((t) => t.key === over.id);
    if (from >= 0 && to >= 0) onChange(arrayMove(tracks, from, to));
  }

  return (
    <div className="adm-r-tracks">
      {tracks.length === 0 && <p className="adm-hint">No tracks yet.</p>}
      <DndContext
        id="release-tracks"
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
        accessibility={{ announcements }}
      >
        <SortableContext
          items={tracks.map((t) => t.key)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="adm-m-fact-list">
            {tracks.map((t, i) => (
              <Row
                key={t.key}
                track={t}
                index={i}
                count={tracks.length}
                errors={errors[t.key] ?? {}}
                showErrors={showErrors}
                members={members}
                membersError={membersError}
                onRetryMembers={onRetryMembers}
                onPatch={(change) => patch(t.key, change)}
                onLead={() => onChange(toggleLead(tracks, t.key))}
                onMoveBy={(d) => moveBy(i, d)}
                onRemove={() => onChange(tracks.filter((x) => x.key !== t.key))}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <div>
        <button
          type="button"
          className="adm-btn"
          onClick={() => onChange([...tracks, emptyTrack()])}
        >
          Add track
        </button>
      </div>
    </div>
  );
}
