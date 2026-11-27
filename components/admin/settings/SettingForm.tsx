"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import type { SettingFormState } from "./use-settings";

/** What the frame needs from a form; every `SettingFormState` fits. */
type FormLike = Pick<
  SettingFormState<unknown>,
  | "status"
  | "loadError"
  | "retry"
  | "dirty"
  | "stored"
  | "saving"
  | "formError"
  | "check"
  | "save"
  | "discard"
>;

/**
 * The body of a settings section: loads, then the fields, then one Save / Discard bar for every key the
 * section edits. Nothing is sent until Save; an invalid draft is not sent and the first bad field gets focus.
 */
export function SettingForm({
  forms,
  savedMessage,
  children,
}: {
  forms: FormLike[];
  /** The toast after every changed key saved. */
  savedMessage: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLFormElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // After an invalid Save the errors have rendered: move to the first field that has one.
  useEffect(() => {
    if (focusTick === 0) return;
    root.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [focusTick]);

  const failed = forms.find((f) => f.status === "error");
  if (failed) {
    return (
      <div className="adm-set-load" role="alert">
        <span className="adm-p-error">{failed.loadError}</span>
        <button
          type="button"
          className="adm-btn"
          onClick={() =>
            forms.forEach((f) => f.status === "error" && f.retry())
          }
        >
          Try again
        </button>
      </div>
    );
  }
  if (forms.some((f) => f.status === "loading")) {
    return (
      <p className="adm-hint" role="status">
        Loading…
      </p>
    );
  }

  const dirty = forms.some((f) => f.dirty);
  const saving = forms.some((f) => f.saving);
  const formError = forms.find((f) => f.formError)?.formError ?? null;
  const isDefault = !dirty && forms.every((f) => !f.stored);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving || !dirty) return;
    // Check every key first, so one bad field does not leave the others half saved.
    const valid = forms.map((f) => f.check()).every(Boolean);
    if (!valid) {
      setFocusTick((n) => n + 1);
      return;
    }
    // One key at a time, and stop at the first that does not save, so a failure leaves the rest untouched.
    const results: string[] = [];
    for (const f of forms) {
      const result = await f.save();
      results.push(result);
      if (result === "invalid" || result === "failed") break;
    }
    if (results.includes("invalid")) setFocusTick((n) => n + 1);
    else if (!results.includes("failed")) {
      setNotice(savedMessage);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setNotice(null), 3000);
    }
  }

  return (
    <>
      <form
        ref={root}
        className="adm-set-form"
        noValidate
        onSubmit={submit}
        onReset={(e) => {
          e.preventDefault();
          forms.forEach((f) => f.discard());
        }}
      >
        {children}
        <div className="adm-set-bar">
          <div className="adm-set-bar-state">
            {dirty && (
              <span className="adm-badge adm-badge-warn">Unsaved changes</span>
            )}
            {isDefault && (
              <span className="adm-badge adm-badge-neutral">
                Showing the default
              </span>
            )}
            {formError && (
              <span role="alert" className="adm-m-error">
                {formError}
              </span>
            )}
          </div>
          <div className="adm-set-bar-actions">
            <button
              type="reset"
              className="adm-btn"
              disabled={!dirty || saving}
            >
              Discard
            </button>
            <button
              type="submit"
              className="adm-btn adm-btn-primary"
              disabled={!dirty || saving}
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </form>
      <div role="status" aria-live="polite">
        {notice && <div className="adm-toast">{notice}</div>}
      </div>
    </>
  );
}
