"use client";

import {
  useDeferredValue,
  useId,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Markdown } from "@/components/ui/Markdown";
import {
  ABOUT_SLUG,
  BODY_MAX,
  PAGE_STATUSES,
  STATUS_LABEL,
  hasRawHtml,
  type AdminPage,
} from "@/lib/pages/admin-view";
import { withSlug, withTitle, type DraftErrors, type PageDraft } from "./draft";

type Tab = "write" | "preview";

type Props = {
  /** The saved page, or null while creating a new one. */
  saved: AdminPage | null;
  draft: PageDraft;
  onChange: (next: PageDraft) => void;
  errors: DraftErrors;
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

const TABS: { value: Tab; label: string }[] = [
  { value: "write", label: "Write" },
  { value: "preview", label: "Preview" },
];

/** Title, slug, status and a markdown body with Write / Preview tabs. The preview is the public renderer. */
export function PageEditor({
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
  const [tab, setTab] = useState<Tab>("write");
  const [confirming, setConfirming] = useState(false);
  const busyNow = busy !== null;
  const preview = useDeferredValue(draft.bodyMd);

  const length = draft.bodyMd.length;
  const rawHtml = hasRawHtml(draft.bodyMd);
  const slugHint =
    draft.slug.trim() === ABOUT_SLUG
      ? "The public About page reads this slug."
      : saved && saved.slug !== draft.slug.trim()
        ? "Changing the slug changes the page’s address."
        : "The page’s address, lowercase letters, numbers and dashes.";

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = tab === "write" ? "preview" : "write";
    setTab(next);
    document.getElementById(id(`tab-${next}`))?.focus();
  }

  return (
    <section
      className="adm-pg-editor"
      aria-label={saved ? `Edit ${saved.title}` : "New page"}
    >
      <div className="adm-m-field-head">
        <h3 className="adm-pg-editor-title">
          {saved ? saved.title : "New page"}
        </h3>
        {dirty && (
          <span className="adm-badge adm-badge-warn" role="status">
            Unsaved changes
          </span>
        )}
      </div>

      {banner}

      <div className="adm-grid-2">
        <Field id={id("title")} label="Title *" error={errors.title}>
          <input
            id={id("title")}
            className="adm-input"
            value={draft.title}
            onChange={(e) => onChange(withTitle(draft, e.target.value))}
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={describedBy(id("title"), false, errors.title)}
            autoComplete="off"
          />
        </Field>
        <Field
          id={id("slug")}
          label="Slug *"
          hint={slugHint}
          error={errors.slug}
        >
          <input
            id={id("slug")}
            className="adm-input adm-mono"
            value={draft.slug}
            onChange={(e) => onChange(withSlug(draft, e.target.value))}
            aria-invalid={errors.slug ? true : undefined}
            aria-describedby={describedBy(id("slug"), slugHint, errors.slug)}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
      </div>

      <Field id={id("status")} label="Status">
        <select
          id={id("status")}
          className="adm-input"
          value={draft.status}
          onChange={(e) =>
            onChange({
              ...draft,
              status: e.target.value as PageDraft["status"],
            })
          }
        >
          {PAGE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </Field>

      <div className="adm-field">
        <div className="adm-pg-tabbar">
          <div role="tablist" aria-label="Body" className="adm-seg-wrap">
            {TABS.map((t) => (
              <button
                key={t.value}
                id={id(`tab-${t.value}`)}
                type="button"
                role="tab"
                className="adm-seg"
                aria-selected={tab === t.value}
                aria-controls={id(`panel-${t.value}`)}
                tabIndex={tab === t.value ? 0 : -1}
                onClick={() => setTab(t.value)}
                onKeyDown={onTabKey}
              >
                {t.label}
              </button>
            ))}
          </div>
          <span
            className={`adm-hint adm-mono${errors.bodyMd ? " adm-m-error" : ""}`}
          >
            {length.toLocaleString("en")} / {BODY_MAX.toLocaleString("en")}{" "}
            characters
          </span>
        </div>

        <div
          id={id("panel-write")}
          role="tabpanel"
          aria-labelledby={id("tab-write")}
          hidden={tab !== "write"}
        >
          <label className="sr-only" htmlFor={id("body")}>
            Page body (markdown)
          </label>
          <textarea
            id={id("body")}
            className="adm-input adm-mono adm-pg-body"
            value={draft.bodyMd}
            onChange={(e) => onChange({ ...draft, bodyMd: e.target.value })}
            aria-invalid={errors.bodyMd ? true : undefined}
            aria-describedby={describedBy(id("body"), false, errors.bodyMd)}
            spellCheck
            rows={16}
          />
        </div>
        <div
          id={id("panel-preview")}
          role="tabpanel"
          aria-labelledby={id("tab-preview")}
          hidden={tab !== "preview"}
          className="adm-pg-preview"
        >
          {preview.trim() ? (
            <Markdown>{preview}</Markdown>
          ) : (
            <p className="adm-hint">Nothing to preview yet.</p>
          )}
        </div>

        {errors.bodyMd && (
          <span id={`${id("body")}-err`} className="adm-m-error">
            {errors.bodyMd}
          </span>
        )}
        {rawHtml && (
          <span
            className="adm-badge adm-badge-warn adm-s-missing"
            role="status"
          >
            This page has HTML tags. The site shows them as plain text instead
            of rendering them. Use markdown instead.
          </span>
        )}
      </div>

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
          {busy === "save" ? "Saving…" : saved ? "Save page" : "Create page"}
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
                Delete {saved.title}? This can’t be undone.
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
                Delete page
              </button>
              {saved.status === "published" && (
                <span id={id("delete-hint")} className="adm-hint">
                  Archive a published page before deleting it.
                </span>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
