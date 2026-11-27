"use client";

import { useId, useState, type ReactNode } from "react";
import { Markdown } from "@/components/ui/Markdown";
import {
  fromLocalInput,
  PHASE_BADGE,
  POST_STATUSES,
  STATUS_LABEL,
  type AdminMemberOption,
  type AdminPost,
  type AdminTag,
} from "@/lib/blog/admin-view";
import { excerptFrom, readingMinutes } from "@/lib/blog/text";
import { formatKstAndBangkok } from "@/lib/time";
import { CoverPicker } from "./CoverPicker";
import { withTitle, type DraftErrors, type PostDraft } from "./draft";

type Props = {
  /** The saved post (list row), or null while writing a new one. */
  saved: AdminPost | null;
  draft: PostDraft;
  onChange: (next: PostDraft) => void;
  tags: AdminTag[];
  members: AdminMemberOption[];
  missing: string[];
  errors: DraftErrors;
  dirty: boolean;
  busy: boolean;
  /** A message from the server or the network for the last save. */
  error: string | null;
  /** Shown above the form (the "discard changes?" prompt). */
  banner?: ReactNode;
  onSave: () => void;
  onClose: () => void;
  /** Opens the AI Queue tab (for AI drafts, whose status is decided there). */
  onOpenQueue: () => void;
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

/** The post editor. Controlled: the parent owns the draft, the saved copy and every request. */
export function PostEditor({
  saved,
  draft,
  onChange,
  tags,
  members,
  missing,
  errors,
  dirty,
  busy,
  error,
  banner,
  onSave,
  onClose,
  onOpenQueue,
}: Props) {
  const uid = useId();
  const [picking, setPicking] = useState(false);
  const update = (patch: Partial<PostDraft>) =>
    onChange({ ...draft, ...patch });
  const id = (name: string) => `${uid}-${name}`;
  const blocked = missing.length > 0 || errors.any;
  const need = (field: string, value: string) =>
    missing.includes(field) && value.trim() === "";

  // An AI draft's status and time are decided by approving or rejecting it in the AI Queue.
  const fromAi = saved?.source === "ai";
  const publishIso = fromLocalInput(draft.publishAt);
  const minutes = readingMinutes(draft.bodyMd);
  const autoExcerpt = excerptFrom(draft.bodyMd);

  return (
    <section
      className="adm-card adm-m-editor adm-bl-editor"
      aria-labelledby={id("h")}
    >
      {banner}

      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 id={id("h")} className="text-lg font-semibold break-words">
            {saved ? "Edit post" : "New post"}
          </h2>
          {saved && (
            <span className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--muted)]">
              <span
                className={`adm-badge adm-badge-${PHASE_BADGE[saved.phase].tone}`}
              >
                {PHASE_BADGE[saved.phase].label}
              </span>
              {fromAi && (
                <span className="adm-badge adm-badge-neutral">
                  Written by AI
                </span>
              )}
            </span>
          )}
        </div>
        {dirty && <span className="adm-badge adm-badge-warn">Unsaved</span>}
        <button
          type="button"
          className="adm-ibtn"
          aria-label="Close editor"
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

      <Field id={id("title")} label="Title" required>
        <input
          id={id("title")}
          className="adm-input"
          value={draft.title}
          onChange={(e) => onChange(withTitle(draft, e.target.value))}
          data-need={need("title", draft.title) || undefined}
          autoComplete="off"
        />
      </Field>

      <Field
        id={id("slug")}
        label="Slug"
        required
        hint={
          errors.slug
            ? undefined
            : "The post’s address: /blog/your-slug. Changing it breaks old links."
        }
        error={errors.slug}
      >
        <input
          id={id("slug")}
          className="adm-input adm-mono"
          value={draft.slug}
          onChange={(e) => update({ slug: e.target.value, slugTouched: true })}
          aria-invalid={!!errors.slug}
          aria-describedby={describedBy(id("slug"), !errors.slug, errors.slug)}
          data-need={need("slug", draft.slug) || undefined}
          autoComplete="off"
          spellCheck={false}
        />
      </Field>

      <Field
        id={id("excerpt")}
        label="Excerpt"
        hint={
          draft.excerpt.trim() === ""
            ? autoExcerpt
              ? `Blank: the list will show “${autoExcerpt}”`
              : "Blank: the first lines of the body are used."
            : "Shown under the title on the blog list."
        }
      >
        <textarea
          id={id("excerpt")}
          className="adm-input"
          rows={2}
          maxLength={300}
          value={draft.excerpt}
          onChange={(e) => update({ excerpt: e.target.value })}
          aria-describedby={`${id("excerpt")}-hint`}
        />
      </Field>

      <div className="adm-m-image">
        <span
          className="adm-thumb adm-ratio-wide adm-m-image-thumb"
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
            From the Media library, licensed images only.
          </span>
        </span>
      </div>

      <div className="adm-grid-2">
        <Field
          id={id("member")}
          label="Member"
          hint="Optional: link the post to a member page."
        >
          <select
            id={id("member")}
            className="adm-input"
            value={draft.memberId}
            onChange={(e) => update({ memberId: e.target.value })}
            aria-describedby={`${id("member")}-hint`}
          >
            <option value="">No member</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </Field>

        <fieldset className="adm-field adm-bl-tags">
          <legend className="adm-label">Tags</legend>
          <span className="flex flex-wrap gap-2">
            {tags.map((t) => (
              <label key={t.slug} className="adm-check adm-bl-tag">
                <input
                  type="checkbox"
                  checked={draft.tags.includes(t.slug)}
                  onChange={(e) =>
                    update({
                      tags: e.target.checked
                        ? [...draft.tags, t.slug]
                        : draft.tags.filter((s) => s !== t.slug),
                    })
                  }
                />
                {t.name}
              </label>
            ))}
            {tags.length === 0 && (
              <span className="adm-hint">No tags yet.</span>
            )}
          </span>
        </fieldset>
      </div>

      <div className="adm-grid-2">
        <Field
          id={id("status")}
          label="Status"
          hint={
            fromAi ? (
              <>
                An AI draft is approved or rejected in the{" "}
                <button
                  type="button"
                  className="adm-bl-link"
                  onClick={onOpenQueue}
                >
                  AI Queue
                </button>
                .
              </>
            ) : (
              "Only published posts appear on the live site."
            )
          }
        >
          <select
            id={id("status")}
            className="adm-input"
            value={fromAi && saved ? saved.status : draft.status}
            disabled={fromAi}
            onChange={(e) =>
              update({ status: e.target.value as PostDraft["status"] })
            }
            aria-describedby={`${id("status")}-hint`}
          >
            {POST_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>

        {draft.status === "published" && !fromAi && (
          <Field
            id={id("at")}
            label="Publish at (Bangkok time)"
            error={errors.publishAt}
            hint={
              errors.publishAt
                ? undefined
                : publishIso
                  ? `${formatKstAndBangkok(publishIso).label}`
                  : "Blank: publish as soon as you save."
            }
          >
            <input
              id={id("at")}
              className="adm-input"
              type="datetime-local"
              value={draft.publishAt}
              onChange={(e) => update({ publishAt: e.target.value })}
              aria-invalid={!!errors.publishAt}
              aria-describedby={describedBy(
                id("at"),
                !errors.publishAt,
                errors.publishAt,
              )}
            />
          </Field>
        )}
      </div>

      <div className="adm-field">
        <div className="adm-m-field-head">
          <label className="adm-label" htmlFor={id("body")}>
            Body (Markdown){draft.status === "published" ? " *" : ""}
          </label>
          <span className="adm-hint">≈ {minutes} min read</span>
        </div>
        <div className="adm-bl-split">
          <textarea
            id={id("body")}
            className="adm-input adm-bl-body"
            value={draft.bodyMd}
            onChange={(e) => update({ bodyMd: e.target.value })}
            data-need={need("body", draft.bodyMd) || undefined}
            spellCheck
          />
          <div
            className="adm-bl-preview"
            role="region"
            aria-label="Preview of the body"
          >
            {draft.bodyMd.trim() === "" ? (
              <p className="adm-hint">The preview appears as you write.</p>
            ) : (
              <Markdown>{draft.bodyMd}</Markdown>
            )}
          </div>
        </div>
      </div>

      {missing.length > 0 && (
        <div className="adm-badge adm-badge-warn adm-bl-missing" role="status">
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
          disabled={!dirty || blocked || busy}
          aria-busy={busy}
        >
          {busy ? "Saving…" : "Save post"}
        </button>
        <button
          type="button"
          className="adm-btn"
          onClick={onClose}
          disabled={busy}
        >
          Cancel
        </button>
      </div>

      {picking && (
        <CoverPicker
          currentId={draft.cover?.id ?? null}
          onPick={(image) => update({ cover: image })}
          onClose={() => setPicking(false)}
        />
      )}
    </section>
  );
}
