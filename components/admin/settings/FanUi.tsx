"use client";

// Small pieces shared by the Fan Club tabs of Settings: loading, the open/discard state of an editor, form
// fields, the media select and the editor frame.
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { FAN_STATUSES, FAN_STATUS_LABEL } from "@/lib/fan/admin-view";
import type { FanStatus, MediaOption } from "@/lib/fan/admin-view";

export const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

// ---------------------------------------------------------------- loading

/**
 * Loads a list when the tab appears, and again on `reload()`. `fetcher` must be a stable function (a module-level
 * one). `initial` skips the first load (the dev preview).
 */
export function useList<T>(fetcher: () => Promise<T>, initial?: T) {
  const [data, setData] = useState<T | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState(0);
  const preloaded = useRef(initial !== undefined);

  useEffect(() => {
    if (preloaded.current) {
      preloaded.current = false;
      return;
    }
    let live = true;
    fetcher()
      .then((r) => {
        if (!live) return;
        setData(r);
        setError(null);
      })
      .catch((e: unknown) => {
        if (live) setError(messageOf(e));
      });
    return () => {
      live = false;
    };
  }, [fetcher, key]);

  return { data, setData, error, reload: () => setKey((k) => k + 1) };
}

/** A short "Saved." message that clears itself. */
export function useFlash() {
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flash = (message: string) => {
    setNotice(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(null), 3000);
  };
  return { notice, flash };
}

export function Loading({
  error,
  onRetry,
  what,
}: {
  error: string | null;
  onRetry: () => void;
  what: string;
}) {
  return error ? (
    <div className="adm-pg-empty" role="alert">
      <span className="adm-m-error">{error}</span>
      <button type="button" className="adm-btn" onClick={onRetry}>
        Try again
      </button>
    </div>
  ) : (
    <p className="adm-hint" role="status">
      Loading {what}…
    </p>
  );
}

// ---------------------------------------------------------------- the open editor

/** What the editor is showing: nothing, a new row, or a saved one. */
export type Target = null | "new" | string;

/**
 * Which row the editor shows and its draft. Switching away from a draft with changes asks first (`pending`),
 * and a reload or closed tab is warned about while there are unsaved changes.
 */
export function useEditing<S extends { id: string }, D>(cfg: {
  items: S[] | null;
  blank: () => D;
  toDraft: (s: S) => D;
  dirty: (a: D, b: D) => boolean;
}) {
  const [target, setTarget] = useState<Target>(null);
  const [draft, setDraft] = useState<D>(cfg.blank);
  const [baseline, setBaseline] = useState<D>(cfg.blank);
  const [pending, setPending] = useState<Target | undefined>(undefined);

  const saved =
    target && target !== "new"
      ? ((cfg.items ?? []).find((s) => s.id === target) ?? null)
      : null;
  const dirty = target !== null && cfg.dirty(draft, baseline);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function show(next: Target, d: D) {
    setTarget(next);
    setDraft(d);
    setBaseline(d);
    setPending(undefined);
  }

  /** Open a row, start a new one, or close the editor. */
  function open(next: Target) {
    if (next === null || next === "new") return show(next, cfg.blank());
    const row = (cfg.items ?? []).find((s) => s.id === next);
    show(row ? next : null, row ? cfg.toDraft(row) : cfg.blank());
  }

  /** Ask before leaving a draft with changes. */
  function request(next: Target) {
    if (next === target) return;
    if (dirty) setPending(next);
    else open(next);
  }

  /** Show the server's copy of a row as the editor's saved state. */
  const showSaved = (row: S) => show(row.id, cfg.toDraft(row));

  return {
    target,
    saved,
    draft,
    setDraft: setDraft as Dispatch<SetStateAction<D>>,
    baseline,
    dirty,
    pending,
    setPending,
    show,
    open,
    request,
    showSaved,
  };
}

/** The "discard changes?" prompt above an editor. */
export function DiscardBanner({
  pending,
  noun,
  onDiscard,
  onKeep,
}: {
  pending: Target | undefined;
  noun: string;
  onDiscard: () => void;
  onKeep: () => void;
}) {
  if (pending === undefined) return null;
  return (
    <div className="adm-m-banner" role="alert">
      <span>
        You have unsaved changes. Discard them and open{" "}
        {pending === "new"
          ? `a new ${noun}`
          : pending === null
            ? "nothing"
            : `another ${noun}`}
        ?
      </span>
      <span className="flex flex-wrap gap-2">
        <button type="button" className="adm-btn" onClick={onDiscard}>
          Discard and open
        </button>
        <button type="button" className="adm-btn" onClick={onKeep}>
          Keep editing
        </button>
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- fields

export const describedBy = (id: string, hint: unknown, error: unknown) =>
  [hint ? `${id}-hint` : "", error ? `${id}-err` : ""]
    .filter(Boolean)
    .join(" ") || undefined;

export function Field({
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

export function StatusField({
  id,
  value,
  onChange,
  hint,
}: {
  id: string;
  value: FanStatus;
  onChange: (next: FanStatus) => void;
  hint: string;
}) {
  return (
    <Field id={id} label="Status" hint={hint}>
      <select
        id={id}
        className="adm-input"
        value={value}
        onChange={(e) => onChange(e.target.value as FanStatus)}
        aria-describedby={`${id}-hint`}
      >
        {FAN_STATUSES.map((s) => (
          <option key={s} value={s}>
            {FAN_STATUS_LABEL[s]}
          </option>
        ))}
      </select>
    </Field>
  );
}

/**
 * A select over licensed media files, with the chosen image's thumbnail. A file the row still points at but that is
 * no longer offered (it lost its license) stays selectable, marked, so saving does not silently drop it.
 */
export function MediaSelect({
  id,
  label,
  hint,
  error,
  value,
  options,
  current,
  empty,
  none,
  onChange,
  preview = true,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  value: string;
  options: MediaOption[];
  /** The file the saved row points at, when it may be missing from `options`. */
  current?: MediaOption | null;
  /** Shown when there is nothing to pick. */
  empty: ReactNode;
  /** Text of the "no file" choice; omit when a file is required. */
  none?: string;
  onChange: (id: string) => void;
  preview?: boolean;
}) {
  const known = options.some((o) => o.id === value);
  const extra = !known && current && current.id === value ? current : null;
  const chosen = options.find((o) => o.id === value) ?? extra;
  return (
    <Field
      id={id}
      label={label}
      hint={options.length === 0 && !extra ? empty : hint}
      error={error}
    >
      <div className="adm-fan-media">
        {preview && chosen && !/\.glb$/i.test(chosen.name) ? (
          // eslint-disable-next-line @next/next/no-img-element -- already served from the Blob CDN
          <img
            className="adm-fan-thumb"
            src={chosen.url}
            alt={chosen.alt ?? ""}
          />
        ) : null}
        <select
          id={id}
          className="adm-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, true, error)}
        >
          <option value="">{none ?? "Choose a file"}</option>
          {extra && (
            <option value={extra.id}>
              {extra.name} · {extra.credit} (no longer available)
            </option>
          )}
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} · {o.credit}
            </option>
          ))}
        </select>
      </div>
    </Field>
  );
}

// ---------------------------------------------------------------- the editor frame

/** Title, badges, the fields, save / discard / close, and a two-step delete. */
export function EditorFrame({
  label,
  title,
  badges,
  banner,
  saved,
  dirty,
  canSave,
  busy,
  error,
  noun,
  deleteNote,
  saveLabel,
  children,
  onSave,
  onDiscard,
  onClose,
  onDelete,
}: {
  label: string;
  title: string;
  badges?: ReactNode;
  banner?: ReactNode;
  /** True when the row is already saved (shows delete, "Save" instead of "Create"). */
  saved: boolean;
  dirty: boolean;
  canSave: boolean;
  busy: "save" | "delete" | null;
  error: string | null;
  noun: string;
  /** What deleting also removes, shown in the confirmation. */
  deleteNote: string;
  saveLabel?: string;
  children: ReactNode;
  onSave: () => void;
  onDiscard: () => void;
  onClose: () => void;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const busyNow = busy !== null;
  return (
    <section className="adm-pg-editor" aria-label={label}>
      <div className="adm-m-field-head">
        <h3 className="adm-pg-editor-title">{title}</h3>
        <span className="flex flex-wrap items-center gap-2">
          {badges}
          {dirty && (
            <span className="adm-badge adm-badge-warn" role="status">
              Unsaved changes
            </span>
          )}
        </span>
      </div>

      {banner}
      {children}

      <div role="alert" className="adm-hint" style={{ color: "var(--bad)" }}>
        {error}
      </div>

      <div className="adm-m-actions">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={onSave}
          disabled={!dirty || !canSave || busyNow}
          aria-busy={busy === "save"}
        >
          {busy === "save"
            ? "Saving…"
            : (saveLabel ?? (saved ? `Save ${noun}` : `Create ${noun}`))}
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
                Delete this {noun}? {deleteNote} This can’t be undone.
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
              Delete {noun}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
