"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import {
  cooldownRemainingMs,
  MAX_MESSAGE_LEN,
  toneColor,
  type FeedMessage,
  type LiveFailure,
  type RoomPhase,
  type SendResult,
} from "@/lib/fan/live-core";
import "@/styles/fan-live.css";
import { useClockSelect, type RoomClock } from "./roomClock";

interface Props {
  clock: RoomClock;
  messages: FeedMessage[];
  signedIn: boolean;
  signInHref: string;
  /** null = this countdown has no waiting room yet */
  phase: RoomPhase | null;
  slowModeSec: number;
  lastSentAt: number | null;
  canRead: boolean;
  send: (body: string) => Promise<SendResult>;
}

const ERRORS: Record<LiveFailure | "network", string> = {
  slow_mode: "Slow mode is on, wait a moment.",
  closed: "The room is closed right now.",
  not_allowed: "Your account can’t chat right now.",
  sign_in: "Sign in to chat.",
  not_found: "This room is gone.",
  network: "Couldn’t send. Check your connection and try again.",
};

/** Room chat. Guests see why they can’t read it; signed-in fans get a slow-mode aware composer. */
export function ChatPanel({
  clock,
  messages,
  signedIn,
  signInHref,
  phase,
  slowModeSec,
  lastSentAt,
  canRead,
  send,
}: Props) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLUListElement>(null);
  const stick = useRef(true);

  // Seconds of slow-mode wait left on the server-synced clock (0 = can send).
  const wait =
    useClockSelect(clock, (now) =>
      Math.ceil(cooldownRemainingMs(lastSentAt, slowModeSec, now) / 1000),
    ) ?? 0;

  // Keep the newest message in view unless the fan scrolled up to read.
  useEffect(() => {
    const el = logRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const open = signedIn && phase === "open";
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || busy || wait > 0) return;
    setBusy(true);
    setError(null);
    const r = await send(body);
    setBusy(false);
    if (r.ok) setDraft("");
    else setError(ERRORS[r.reason]);
  };

  return (
    <aside className="live-chat" aria-labelledby="live-chat-title">
      <span id="live-chat-title" className="live-lbl">
        Room chat
      </span>
      {signedIn && canRead && messages.length > 0 ? (
        <ul
          ref={logRef}
          className="live-log"
          // No role="log": it would replace the list role and orphan the <li> children.
          aria-live="polite"
          aria-label="Room chat messages"
          tabIndex={0}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 48;
          }}
        >
          {messages.map((m) => (
            <li key={m.id} className="live-msg">
              <span
                className="live-avatar"
                style={{ background: toneColor(m.tone) }}
                aria-hidden="true"
              />
              <span className="live-msg-body">
                <span className="live-who">@{m.name}</span>
                <span className="live-text">{m.body}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="live-empty">
          {!signedIn ? (
            <span>
              Guests can watch the countdown and see who’s here.{" "}
              <Link href={signInHref}>Sign in</Link> to read the chat and say
              something to GLLIT.
            </span>
          ) : phase === null ? (
            "The chat opens together with the waiting room."
          ) : (
            "No messages yet. Be the first to say hi."
          )}
        </p>
      )}

      <form className="live-form" onSubmit={submit}>
        <label htmlFor="live-msg" className="sr-only">
          Message
        </label>
        <input
          id="live-msg"
          className="live-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={MAX_MESSAGE_LEN}
          autoComplete="off"
          disabled={!open}
          placeholder={
            !signedIn
              ? "Sign in to chat"
              : phase === "open"
                ? "Say something to GLLIT"
                : phase === "before"
                  ? "Chat opens soon"
                  : "Chat is closed"
          }
        />
        <Button
          type="submit"
          className="live-send"
          disabled={!open || busy || wait > 0 || draft.trim() === ""}
        >
          {wait > 0 ? `${wait}s` : "Send"}
        </Button>
      </form>
      <p
        className={`live-status ${error ? "live-status-err" : ""}`}
        role="status"
        aria-live="polite"
      >
        {error ??
          (open && wait > 0
            ? `Slow mode: one message every ${slowModeSec}s.`
            : "")}
      </p>
    </aside>
  );
}
