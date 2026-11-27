"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SettingIssue } from "@/lib/settings/admin-view";
import {
  SETTING_DEFAULTS,
  SETTING_SCHEMAS,
  type SettingKey,
  type SettingValue,
} from "@/lib/settings/schema";
import { loadSettings, putSetting, SettingsApiError } from "./api";
import { issueMap } from "./issues";

/** How a form's draft maps to the stored value. Keep it a module-level constant so it stays stable. */
export type SettingAdapter<K extends SettingKey, D> = {
  toDraft: (value: SettingValue<K>) => D;
  /** The value to validate and send. Drops what the draft only needs for editing (row ids, empty optionals). */
  toValue: (draft: D) => unknown;
};

/** For a setting whose draft is the value itself. */
export const plainAdapter = <K extends SettingKey>(): SettingAdapter<
  K,
  SettingValue<K>
> => ({ toDraft: (v) => v, toValue: (d) => d });

export type SaveResult = "saved" | "invalid" | "failed" | "clean";

export type SettingFormState<D> = {
  status: "loading" | "error" | "ready";
  loadError: string | null;
  retry: () => void;

  draft: D;
  setDraft: (next: D | ((draft: D) => D)) => void;
  /** Error text by field: the issue path joined with dots (`2.href`), "" for the value as a whole. */
  errors: Record<string, string>;
  /** A problem that is not about one field (could not reach the server, not allowed, ...). */
  formError: string | null;

  dirty: boolean;
  /** False while the key still shows its built-in default. */
  stored: boolean;
  saving: boolean;

  /** Validates the draft; when it is not valid, shows the errors and returns false. */
  check: () => boolean;
  save: () => Promise<SaveResult>;
  discard: () => void;
  /** Puts the built-in default into the draft. Nothing is saved until Save. */
  reset: () => void;
};

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

/**
 * One setting as an editable form: loads the key once (sections that mount together share one request),
 * keeps a local draft, validates it with the key's own schema and saves only this key.
 */
export function useSettingForm<K extends SettingKey, D>(
  key: K,
  adapter: SettingAdapter<K, D>,
): SettingFormState<D> {
  const [load, setLoad] = useState<{
    status: "loading" | "error" | "ready";
    message: string | null;
  }>({ status: "loading", message: null });
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState<SettingValue<K>>(
    SETTING_DEFAULTS[key] as SettingValue<K>,
  );
  const [stored, setStored] = useState(false);
  const [draft, setDraftState] = useState<D>(() =>
    adapter.toDraft(SETTING_DEFAULTS[key] as SettingValue<K>),
  );
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [serverIssues, setServerIssues] = useState<SettingIssue[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadSettings().then(
      (all) => {
        if (!live) return;
        const current = all[key] as { value: SettingValue<K>; stored: boolean };
        setSaved(current.value);
        setStored(current.stored);
        setDraftState(adapter.toDraft(current.value));
        setLoad({ status: "ready", message: null });
      },
      (e) => {
        if (live) setLoad({ status: "error", message: messageOf(e) });
      },
    );
    return () => {
      live = false;
    };
  }, [key, adapter, attempt]);

  const retry = useCallback(() => {
    setLoad({ status: "loading", message: null });
    setAttempt((n) => n + 1);
  }, []);

  const savedJson = useMemo(
    () => JSON.stringify(adapter.toValue(adapter.toDraft(saved))),
    [adapter, saved],
  );
  const ready = load.status === "ready";
  const dirty = ready && JSON.stringify(adapter.toValue(draft)) !== savedJson;

  // A reload or a closed tab would lose the draft.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const setDraft = useCallback((next: D | ((d: D) => D)) => {
    setDraftState(next);
    // The server's complaint was about the old text.
    setServerIssues([]);
    setFormError(null);
  }, []);

  const local = useMemo(
    () => SETTING_SCHEMAS[key].safeParse(adapter.toValue(draft)),
    [key, adapter, draft],
  );
  const errors = useMemo(
    () =>
      issueMap(
        serverIssues.length > 0
          ? serverIssues
          : showErrors && !local.success
            ? (local.error.issues as SettingIssue[])
            : [],
      ),
    [serverIssues, showErrors, local],
  );

  const check = () => {
    if (!dirty || local.success) return true;
    setShowErrors(true);
    return false;
  };

  const save = async (): Promise<SaveResult> => {
    if (!dirty) return "clean";
    if (!check()) return "invalid";
    setSaving(true);
    setFormError(null);
    setServerIssues([]);
    try {
      const result = await putSetting(key, adapter.toValue(draft));
      const value = result.value as SettingValue<K>;
      setSaved(value);
      setStored(true);
      setDraftState(adapter.toDraft(value));
      setShowErrors(false);
      return "saved";
    } catch (e) {
      if (e instanceof SettingsApiError && e.issues.length > 0) {
        setServerIssues(e.issues);
        return "invalid";
      }
      setFormError(messageOf(e));
      return "failed";
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    setDraftState(adapter.toDraft(saved));
    setShowErrors(false);
    setServerIssues([]);
    setFormError(null);
  };

  const reset = () =>
    setDraft(adapter.toDraft(SETTING_DEFAULTS[key] as SettingValue<K>));

  return {
    status: load.status,
    loadError: load.message,
    retry,
    draft,
    setDraft,
    errors,
    formError,
    dirty,
    stored,
    saving,
    check,
    save,
    discard,
    reset,
  };
}
