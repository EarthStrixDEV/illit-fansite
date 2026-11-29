"use client";

import { useEffect, useId, useRef, useState } from "react";
import { plainAdapter, useSettingForm } from "./use-settings";

const SEASON = plainAdapter<"game_season">();

type PanelProps = {
  /** The season the leaderboard shows now. */
  current: string;
  draft: string;
  onDraft: (next: string) => void;
  /** Why the draft is not a valid season name, or null. */
  error: string | null;
  /** A problem that is not about the name (could not reach the server, ...). */
  formError: string | null;
  saving: boolean;
  /** Validates the draft and returns whether the confirm may open. */
  onRequest: () => boolean;
  /** Saves the new season; true when it saved. */
  onConfirm: () => Promise<boolean>;
  onDiscard: () => void;
};

/** The season name and the "Start a new season" confirm. The leaderboard changes only after the confirm. */
export function GameSeasonPanel({
  current,
  draft,
  onDraft,
  error,
  formError,
  saving,
  onRequest,
  onConfirm,
  onDiscard,
}: PanelProps) {
  const uid = useId();
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const next = draft.trim();
  const changed = next !== current;

  async function confirm() {
    const saved = await onConfirm();
    setConfirming(false);
    if (!saved) return;
    setNotice(`Season ${next} started.`);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(null), 3000);
  }

  return (
    <div className="adm-game-season">
      <h3 className="adm-game-sub">Season</h3>
      <p className="adm-hint">
        Current season: <strong>{current}</strong>. The leaderboard shows this
        season only.
      </p>
      <div className="adm-field">
        <label className="adm-label" htmlFor={`${uid}-season`}>
          Season name
        </label>
        <div className="adm-game-season-row">
          <input
            id={`${uid}-season`}
            className="adm-input"
            value={draft}
            onChange={(e) => {
              onDraft(e.target.value);
              setConfirming(false);
            }}
            maxLength={40}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${uid}-season-hint${error ? ` ${uid}-season-err` : ""}`}
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            className="adm-btn adm-btn-primary"
            disabled={!changed || saving || confirming}
            onClick={() => setConfirming(onRequest())}
          >
            Start a new season
          </button>
        </div>
        <span id={`${uid}-season-hint`} className="adm-hint">
          Up to 16 letters, numbers, spaces, - or _. Example: S2.
        </span>
        {error && (
          <span id={`${uid}-season-err`} className="adm-m-error">
            {error}
          </span>
        )}
      </div>

      {confirming && (
        <div className="adm-m-banner" role="alert">
          <span>
            Start season “{next}”? The leaderboard will be empty for everyone.
            Scores from “{current}” are kept, but players no longer see them.
            Change the name back to “{current}” to bring them back.
          </span>
          <span className="flex flex-wrap gap-2">
            <button
              type="button"
              className="adm-btn adm-btn-primary"
              onClick={confirm}
              disabled={saving}
              aria-busy={saving}
            >
              {saving ? "Starting…" : "Yes, start season"}
            </button>
            <button
              type="button"
              className="adm-btn"
              onClick={() => setConfirming(false)}
              disabled={saving}
            >
              Cancel
            </button>
          </span>
        </div>
      )}
      {changed && !confirming && (
        <button
          type="button"
          className="adm-btn adm-game-season-discard"
          onClick={onDiscard}
        >
          Discard season change
        </button>
      )}
      {formError && (
        <p role="alert" className="adm-m-error">
          {formError}
        </p>
      )}
      <div role="status" aria-live="polite">
        {notice && <div className="adm-toast">{notice}</div>}
      </div>
    </div>
  );
}

/** The season of the leaderboard, loaded and saved as the `game_season` setting. */
export function GameSeason() {
  const form = useSettingForm("game_season", SEASON);
  // The saved season: the draft whenever it has no unsaved change.
  const [current, setCurrent] = useState<string | null>(null);
  if (form.status === "ready" && !form.dirty && current !== form.draft)
    setCurrent(form.draft);

  if (form.status === "error")
    return (
      <div className="adm-set-load" role="alert">
        <span className="adm-p-error">{form.loadError}</span>
        <button type="button" className="adm-btn" onClick={form.retry}>
          Try again
        </button>
      </div>
    );
  if (form.status === "loading" || current === null)
    return (
      <p className="adm-hint" role="status">
        Loading…
      </p>
    );

  return (
    <GameSeasonPanel
      current={current}
      draft={form.draft}
      onDraft={form.setDraft}
      error={form.errors[""] ?? null}
      formError={form.formError}
      saving={form.saving}
      onRequest={form.check}
      onConfirm={async () => (await form.save()) === "saved"}
      onDiscard={form.discard}
    />
  );
}
