"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  MEMBER_STATUSES,
  slugify,
  STATUS_LABEL,
  type AdminMember,
  type MemberStatus,
} from "@/lib/members/admin-view";
import {
  draftCompleteness,
  type DraftErrors,
  type MemberDraft,
  type PickedImage,
} from "./draft";
import { FactsEditor } from "./FactsEditor";
import { MediaPickerDialog } from "./MediaPickerDialog";

type Props = {
  /** The saved member, or null while creating a new one. */
  saved: AdminMember | null;
  draft: MemberDraft;
  onChange: (next: MemberDraft) => void;
  errors: DraftErrors;
  /** Field errors appear (and fields become aria-invalid) only after the first failed save. */
  showErrors: boolean;
  dirty: boolean;
  busy: "save" | "delete" | null;
  /** A message from the server or the network for the last action. */
  error: string | null;
  /** Bumped by the parent when a save was refused, to move focus to the first invalid field. */
  focusTick: number;
  /** Shown above the form (the "discard changes?" prompt). */
  banner?: ReactNode;
  onSave: () => void;
  onPublish: () => void;
  onDiscard: () => void;
  onDelete: () => void;
};

function Field({
  id,
  label,
  required,
  empty,
  badge,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  empty?: boolean;
  badge?: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="adm-field">
      <div className="adm-m-field-head">
        <label className="adm-label" htmlFor={id}>
          {label}
          {required ? " *" : ""}
        </label>
        {badge ??
          (empty ? (
            <span className="adm-badge adm-badge-neutral">Empty</span>
          ) : null)}
      </div>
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

function ImageField({
  label,
  noun,
  ratio,
  image,
  onChoose,
  onRemove,
}: {
  label: string;
  noun: string;
  ratio: "sq" | "wide";
  image: PickedImage | null;
  onChoose: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="adm-field">
      <div className="adm-m-field-head">
        <span className="adm-label">{label}</span>
        {!image && <span className="adm-badge adm-badge-neutral">Empty</span>}
      </div>
      <div className="adm-m-image">
        <span
          className={`adm-thumb adm-ratio-${ratio} adm-m-image-thumb`}
          data-empty={image ? undefined : "true"}
        >
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element -- already served from the Blob CDN
            <img src={image.url} alt={`Current ${noun}`} />
          ) : (
            "No image"
          )}
        </span>
        <span className="flex flex-wrap gap-2">
          <button type="button" className="adm-btn" onClick={onChoose}>
            {image ? `Change ${noun}` : `Choose ${noun}`}
          </button>
          {image && (
            <button type="button" className="adm-btn" onClick={onRemove}>
              Remove {noun}
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

/** The side editor. Controlled: the parent owns the draft, the saved copy and every request. */
export function MemberEditor({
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
  onSave,
  onPublish,
  onDiscard,
  onDelete,
}: Props) {
  const uid = useId();
  const rootRef = useRef<HTMLElement>(null);
  const [picking, setPicking] = useState<"avatar" | "cover" | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (focusTick > 0)
      rootRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
  }, [focusTick]);

  const update = (patch: Partial<MemberDraft>) =>
    onChange({ ...draft, ...patch });
  const id = (name: string) => `${uid}-${name}`;
  const err = <K extends "stageName" | "slug" | "birthDate" | "colorHex">(
    k: K,
  ) => (showErrors ? errors[k] : undefined);

  const progress = draftCompleteness(draft);
  const savedStatus: MemberStatus | null = saved?.status ?? null;
  const unsourced = errors.unsourced;
  const publishBlocked = unsourced > 0;
  const colorForPicker = /^#[0-9a-fA-F]{6}$/.test(draft.colorHex)
    ? draft.colorHex
    : "#000000";
  const title = saved ? saved.stageName : "New member";
  const busyNow = busy !== null;

  return (
    <section
      ref={rootRef}
      className="adm-card adm-m-editor"
      aria-labelledby={id("title")}
    >
      {banner}

      <div className="flex items-center gap-3">
        <span
          className="adm-m-swatch adm-m-swatch-lg"
          style={{
            backgroundColor: draft.colorHex,
            backgroundImage: draft.avatar
              ? `url("${draft.avatar.url}")`
              : undefined,
          }}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <h2 id={id("title")} className="text-lg font-semibold break-words">
            {title}
          </h2>
          <span className="text-[13px] text-[var(--muted)]">
            {saved ? (
              <>
                /members/<span className="adm-mono">{saved.slug}</span>
              </>
            ) : (
              "Not saved yet"
            )}
          </span>
        </div>
        {dirty && <span className="adm-badge adm-badge-warn">Unsaved</span>}
      </div>

      <div
        className="flex flex-wrap items-center gap-2"
        aria-label="Completeness"
        role="group"
      >
        <span className="adm-mono text-xs text-[var(--muted)]">
          Complete {progress.filled}/{progress.total}
        </span>
        <span
          className={`adm-badge ${progress.ready ? "adm-badge-ok" : "adm-badge-warn"}`}
        >
          {progress.ready ? "Ready" : "Needs data"}
        </span>
        {savedStatus && (
          <span className="adm-badge adm-badge-neutral">
            Saved as {STATUS_LABEL[savedStatus]}
          </span>
        )}
      </div>

      <Field
        id={id("stage")}
        label="Stage name"
        required
        error={err("stageName")}
      >
        <input
          id={id("stage")}
          className="adm-input"
          value={draft.stageName}
          onChange={(e) =>
            update({
              stageName: e.target.value,
              ...(draft.slugTouched ? {} : { slug: slugify(e.target.value) }),
            })
          }
          aria-invalid={!!err("stageName")}
          aria-describedby={describedBy(id("stage"), false, err("stageName"))}
          autoComplete="off"
        />
      </Field>

      <Field
        id={id("slug")}
        label="Slug"
        required
        hint={
          saved
            ? "Changing the slug changes the address of the member’s page."
            : "Filled in from the stage name until you edit it. Used in /members/<slug>."
        }
        error={err("slug")}
      >
        <input
          id={id("slug")}
          className="adm-input adm-mono"
          value={draft.slug}
          onChange={(e) => update({ slug: e.target.value, slugTouched: true })}
          aria-invalid={!!err("slug")}
          aria-describedby={describedBy(id("slug"), true, err("slug"))}
          autoComplete="off"
          spellCheck={false}
        />
      </Field>

      <Field
        id={id("native")}
        label="Native name"
        empty={!draft.nameNative.trim()}
      >
        <input
          id={id("native")}
          className="adm-input"
          value={draft.nameNative}
          onChange={(e) => update({ nameNative: e.target.value })}
          autoComplete="off"
        />
      </Field>

      <div className="adm-grid-2">
        <Field
          id={id("born")}
          label="Birthday"
          empty={!draft.birthDate}
          error={err("birthDate")}
        >
          <input
            id={id("born")}
            className="adm-input"
            type="date"
            value={draft.birthDate}
            onChange={(e) => update({ birthDate: e.target.value })}
            aria-invalid={!!err("birthDate")}
            aria-describedby={describedBy(id("born"), false, err("birthDate"))}
          />
        </Field>
        <Field
          id={id("nat")}
          label="Nationality"
          empty={!draft.nationality.trim()}
        >
          <input
            id={id("nat")}
            className="adm-input"
            value={draft.nationality}
            onChange={(e) => update({ nationality: e.target.value })}
            autoComplete="off"
          />
        </Field>
      </div>

      <Field
        id={id("pos")}
        label="Position"
        empty={!draft.positionText.trim()}
        hint="Separate with commas. Leave empty until an official profile lists positions."
      >
        <input
          id={id("pos")}
          className="adm-input"
          value={draft.positionText}
          onChange={(e) => update({ positionText: e.target.value })}
          aria-describedby={`${id("pos")}-hint`}
          autoComplete="off"
        />
      </Field>

      <Field id={id("real")} label="Birth name" empty={!draft.realName.trim()}>
        <input
          id={id("real")}
          className="adm-input"
          value={draft.realName}
          onChange={(e) => update({ realName: e.target.value })}
          autoComplete="off"
        />
      </Field>

      <Field id={id("bio")} label="Bio" empty={!draft.bio.trim()}>
        <textarea
          id={id("bio")}
          className="adm-input"
          rows={4}
          value={draft.bio}
          onChange={(e) => update({ bio: e.target.value })}
        />
      </Field>

      <Field
        id={id("color")}
        label="Card color"
        required
        badge={<span className="adm-badge adm-badge-warn">Fan-picked</span>}
        hint="Shown with a “fan-picked” label until an official color exists."
        error={err("colorHex")}
      >
        <div className="adm-m-color">
          <input
            id={id("color")}
            type="color"
            value={colorForPicker}
            onChange={(e) => update({ colorHex: e.target.value.toUpperCase() })}
            aria-describedby={`${id("color")}-hint`}
          />
          <input
            className="adm-input adm-mono"
            style={{ width: 128 }}
            aria-label="Card color hex code"
            value={draft.colorHex}
            onChange={(e) => update({ colorHex: e.target.value })}
            aria-invalid={!!err("colorHex")}
            aria-describedby={describedBy(id("color"), false, err("colorHex"))}
            spellCheck={false}
            autoComplete="off"
          />
        </div>
      </Field>

      <ImageField
        label="Avatar"
        noun="avatar"
        ratio="sq"
        image={draft.avatar}
        onChoose={() => setPicking("avatar")}
        onRemove={() => update({ avatar: null })}
      />
      <ImageField
        label="Cover"
        noun="cover"
        ratio="wide"
        image={draft.cover}
        onChoose={() => setPicking("cover")}
        onRemove={() => update({ cover: null })}
      />

      <FactsEditor
        facts={draft.facts}
        onChange={(facts) => update({ facts })}
        errors={showErrors ? errors.facts : {}}
      />

      <Field
        id={id("status")}
        label="Status"
        hint={
          publishBlocked
            ? `${unsourced} ${unsourced === 1 ? "fact needs" : "facts need"} a source URL before this member can be published.`
            : "Only published members appear on the live site."
        }
        error={showErrors ? errors.publish : undefined}
      >
        <select
          id={id("status")}
          className="adm-input"
          value={draft.status}
          onChange={(e) => update({ status: e.target.value as MemberStatus })}
          aria-describedby={describedBy(
            id("status"),
            true,
            showErrors && errors.publish,
          )}
          aria-invalid={showErrors && !!errors.publish}
        >
          {MEMBER_STATUSES.map((s) => (
            <option
              key={s}
              value={s}
              disabled={
                s === "published" &&
                publishBlocked &&
                draft.status !== "published"
              }
            >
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
          disabled={!dirty || busyNow}
          aria-busy={busy === "save"}
        >
          {busy === "save"
            ? "Saving…"
            : saved
              ? "Save changes"
              : "Create member"}
        </button>
        <button
          type="button"
          className="adm-btn"
          onClick={onDiscard}
          disabled={!dirty || busyNow}
        >
          Discard
        </button>
        {savedStatus !== "published" && (
          <button
            type="button"
            className="adm-btn"
            onClick={onPublish}
            disabled={publishBlocked || busyNow}
            aria-describedby={
              publishBlocked ? `${id("status")}-hint` : undefined
            }
          >
            Publish
          </button>
        )}
        {saved && (
          <a
            className="adm-btn"
            href={`/members/${saved.slug}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Preview on site
          </a>
        )}
      </div>

      {saved && (
        <div className="adm-m-danger">
          {confirming ? (
            <>
              <span className="text-[13px]">
                Delete {saved.stageName} and all their facts? This can’t be
                undone.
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
                Delete member
              </button>
              {saved.status === "published" && (
                <span id={id("delete-hint")} className="adm-hint">
                  Archive a published member before deleting it.
                </span>
              )}
            </>
          )}
        </div>
      )}

      {picking && (
        <MediaPickerDialog
          title={picking === "avatar" ? "Choose an avatar" : "Choose a cover"}
          currentId={
            (picking === "avatar" ? draft.avatar : draft.cover)?.id ?? null
          }
          onPick={(image) =>
            update(picking === "avatar" ? { avatar: image } : { cover: image })
          }
          onClose={() => setPicking(null)}
        />
      )}
    </section>
  );
}
