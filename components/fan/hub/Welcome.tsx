"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { HubViewer } from "@/lib/fan/hub-types";
import { cleanNickname, NICKNAME_MAX } from "@/lib/fan/hub-view";
import "@/styles/fan-hub.css";

function HeartMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 21s-7.5-4.6-10-9.3C.3 8.4 2.2 4 6.2 4c2.3 0 3.9 1.3 5.8 3.4C13.9 5.3 15.5 4 17.8 4c4 0 5.9 4.4 4.2 7.7C19.5 16.4 12 21 12 21z"
        fill="#fff"
      />
    </svg>
  );
}

/**
 * The bar at the top: who is here and which day they are on, a sign-in nudge for guests, or, on a signed-in fan's
 * first visit, the nickname form. `onSaveNickname` returns an error message, or null when it worked.
 */
export function Welcome({
  viewer,
  fandomName,
  themeLabel,
  onSaveNickname,
}: {
  viewer: HubViewer;
  fandomName: string;
  themeLabel: string;
  onSaveNickname: (nickname: string) => Promise<string | null>;
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const nickname = cleanNickname(draft);
    if (nickname === null) {
      setError(
        draft.trim() === ""
          ? "Pick a nickname to continue."
          : `Use 1 to ${NICKNAME_MAX} characters, no line breaks.`,
      );
      return;
    }
    setError(null);
    setSaving(true);
    const failure = await onSaveNickname(nickname);
    setSaving(false);
    if (failure) setError(failure);
  }

  return (
    <div className="hub-glass hub-welcome">
      <div className="hub-welcome-main">
        <span className="hub-avatar">
          <HeartMark />
        </span>
        <div className="hub-welcome-text">
          {viewer.kind === "member" && (
            <>
              <span className="hub-welcome-name">
                Welcome back, {viewer.nickname}
              </span>
              <span className="hub-muted">
                Today is day <b className="hub-day">{viewer.day}</b> you’ve been
                part of {fandomName}. Thanks for staying.
              </span>
            </>
          )}
          {viewer.kind === "guest" && (
            <>
              <span className="hub-welcome-name">Welcome to {fandomName}</span>
              <span className="hub-muted">
                <Link href="/auth/sign-in?redirectTo=%2Ffan">Sign in</Link> to
                save your bias and count your days with the fandom.
              </span>
            </>
          )}
          {viewer.kind === "error" && (
            <>
              <span className="hub-welcome-name">Welcome to {fandomName}</span>
              <span className="hub-muted" role="status">
                Your fan profile could not be loaded just now. Reload to try
                again.
              </span>
            </>
          )}
          {viewer.kind === "new" && (
            <>
              <span className="hub-welcome-name">
                Welcome to {fandomName}! What should we call you?
              </span>
              <form className="hub-nick" onSubmit={submit} noValidate>
                <label className="sr-only" htmlFor="hub-nickname">
                  Nickname
                </label>
                <input
                  id="hub-nickname"
                  className="hub-input"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Your nickname"
                  autoComplete="nickname"
                  maxLength={NICKNAME_MAX * 2}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "hub-nickname-error" : undefined}
                />
                <Button type="submit" loading={saving}>
                  Start
                </Button>
              </form>
              {error && (
                <span
                  id="hub-nickname-error"
                  className="hub-error"
                  role="alert"
                >
                  {error}
                </span>
              )}
            </>
          )}
        </div>
      </div>
      <span className="hub-theme-label" aria-live="polite">
        {themeLabel}
      </span>
    </div>
  );
}
