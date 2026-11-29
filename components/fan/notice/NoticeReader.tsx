"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import {
  MAX_IMAGE_BYTES,
  type NoticeItem,
  type ReminderKind,
} from "@/lib/fan/notice-core";
import {
  ACCEPT,
  pickError,
  STEPS,
  stepStates,
  timedCount,
  type Phase,
} from "@/lib/fan/notice-view";
import "@/styles/fan-notice.css";
import { httpApi, type NoticeApi } from "./api-client";
import { EventList } from "./EventList";

export type NoticeReaderProps = {
  /** false when image storage or the AI key is missing: the page says so instead of failing on click. */
  ready: boolean;
  isEditor: boolean;
  /** The fan's latest reading, so a refresh keeps it. */
  initial: {
    jobId: string;
    phase: "queued" | "done" | "failed";
    items: NoticeItem[];
    error: string | null;
    imageUrl: string | null;
  } | null;
  initialReminders: ReminderKind[];
  api?: NoticeApi;
};

const REMINDERS: { kind: ReminderKind; label: string }[] = [
  { kind: "1h", label: "1 hour before" },
  { kind: "15m", label: "15 min before" },
  { kind: "vote", label: "Voting opens" },
];

const UPLOAD_ERRORS: Record<number, string> = {
  401: "Sign in again to read notices.",
  413: "That image is too large for the server. Try a smaller or compressed copy.",
  415: "Only PNG, JPEG or WebP images can be read.",
  429: "You have used today's 10 readings. Try again tomorrow (Thai time).",
};

export function NoticeReader({
  ready,
  isEditor,
  initial,
  initialReminders,
  api = httpApi,
}: NoticeReaderProps) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    initial?.imageUrl ?? null,
  );
  const [jobId, setJobId] = useState<string | null>(initial?.jobId ?? null);
  const [phase, setPhase] = useState<Phase>(
    initial?.phase === "done"
      ? "done"
      : initial?.phase === "failed"
        ? "failed"
        : "idle",
  );
  const [items, setItems] = useState<NoticeItem[]>(
    initial?.phase === "done" ? initial.items : [],
  );
  const [error, setError] = useState<string | null>(
    initial?.phase === "failed" ? initial.error : null,
  );
  const [over, setOver] = useState(false);
  const [reminders, setReminders] = useState<ReminderKind[]>(initialReminders);
  const [reminderBusy, setReminderBusy] = useState<ReminderKind | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const objectUrl = useRef<string | null>(null);

  // Local preview URLs are released when replaced (in `pick`) and when the page goes away.
  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  const busy = phase === "uploading" || phase === "reading";
  const steps = stepStates(phase);
  const timed = timedCount(items);

  function pick(f: File | undefined) {
    if (!f || busy) return;
    const bad = pickError(f, MAX_IMAGE_BYTES);
    if (bad) {
      setError(bad);
      setPhase("failed");
      return;
    }
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(f);
    setFile(f);
    setPreviewUrl(objectUrl.current);
    setJobId(null);
    setItems([]);
    setReminders([]);
    setNote(null);
    setError(null);
    setPhase("idle");
  }

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setOver(false);
    pick(e.dataTransfer.files[0]);
  };

  async function run() {
    if (busy) return;
    setError(null);
    setNote(null);
    try {
      let id = jobId;
      if (!id) {
        if (!file) {
          setError("Choose a notice image first.");
          setPhase("failed");
          return;
        }
        setPhase("uploading");
        const up = await api.upload(file);
        if (!up.ok || !up.data.id) {
          setError(
            UPLOAD_ERRORS[up.status] ??
              up.data.error ??
              "Upload failed. Try again.",
          );
          setPhase("failed");
          return;
        }
        id = up.data.id;
        setJobId(id);
      }
      setPhase("reading");
      const r = await api.read(id);
      if (r.ok && r.data.state === "done") {
        setItems(r.data.items ?? []);
        setPhase("done");
        return;
      }
      setError(r.data.error ?? "The notice couldn't be read. Try again.");
      setPhase("failed");
    } catch {
      setError("Network problem. Check your connection and try again.");
      setPhase("failed");
    }
  }

  async function toggleReminder(kind: ReminderKind) {
    if (!jobId || reminderBusy) return;
    const on = !reminders.includes(kind);
    setReminderBusy(kind);
    setNote(null);
    try {
      const r = await api.setReminder(jobId, kind, on);
      if (!r.ok) {
        setNote(r.data.error ?? "Couldn't save the reminder.");
        return;
      }
      setReminders((cur) =>
        r.data.on
          ? [...new Set([...cur, kind])]
          : cur.filter((k) => k !== kind),
      );
      if (on && !r.data.on) setNote("Those moments have already passed.");
    } catch {
      setNote("Network problem. Try again.");
    } finally {
      setReminderBusy(null);
    }
  }

  async function sendToSchedule() {
    if (!jobId || sending) return;
    setSending(true);
    setNote(null);
    try {
      const r = await api.sendToSchedule(jobId);
      if (!r.ok) {
        setNote(r.data.error ?? "Couldn't send to /schedule.");
        return;
      }
      const { created = 0, alreadyThere = 0, skippedNoTime = 0 } = r.data;
      setNote(
        `Added ${created} draft${created === 1 ? "" : "s"} for review in the admin Schedule.` +
          (alreadyThere ? ` ${alreadyThere} already there.` : "") +
          (skippedNoTime ? ` ${skippedNoTime} skipped (no time).` : ""),
      );
    } catch {
      setNote("Network problem. Try again.");
    } finally {
      setSending(false);
    }
  }

  const buttonLabel =
    phase === "uploading"
      ? "Uploading…"
      : phase === "reading"
        ? "Reading the notice…"
        : phase === "failed" && jobId
          ? "Try reading again"
          : phase === "done"
            ? "Read again"
            : "Read with AI";
  const canRun = ready && !busy && (jobId !== null || file !== null);

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-10 pb-24 sm:px-6 sm:pt-12">
      <div className="flex flex-col gap-7">
        <header className="flex flex-col gap-2">
          <Link href="/fan" className="fn-back">
            ← GLLIT hub
          </Link>
          <span className="fn-label text-pop-ink">
            Schedule · AI notice reader
          </span>
          <h1 className="font-display text-[clamp(32px,5vw,48px)] leading-[1.05] font-black tracking-[-0.02em]">
            Drop a Korean notice. Get Thai-time events.
          </h1>
          <p className="max-w-[640px] text-base leading-[1.7] text-muted">
            AI reads the schedule image, translates each line and converts KST
            to Thai time (ICT, two hours behind). Always check against the
            original notice before you share.
          </p>
        </header>

        <div className="fn-grid">
          <section className="fn-card fn-card-left" aria-labelledby="fn-image">
            <span id="fn-image" className="fn-label">
              1 · Notice image
            </span>
            <label
              className={`fn-zone ${over ? "fn-zone-over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={onDrop}
            >
              <input
                ref={input}
                type="file"
                accept={ACCEPT}
                className="fn-file"
                disabled={busy}
                onChange={(e) => {
                  pick(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {previewUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local preview or the fan's own upload */}
                  <img
                    src={previewUrl}
                    alt="The notice image you chose"
                    className="fn-preview"
                  />
                  <span className="fn-preview-bar">
                    {busy ? "Working…" : "Tap to choose a different image"}
                  </span>
                </>
              ) : (
                <>
                  <svg
                    width="40"
                    height="40"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="text-pop-ink"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <circle cx="9" cy="9" r="2" />
                    <path d="M21 15l-5-5L5 21" />
                  </svg>
                  <span className="font-display text-lg font-bold">
                    Drop the schedule image here
                  </span>
                  {/* The drop zone stays blush in dark mode, so its secondary text is a fixed dark tone, not the theme's muted. */}
                  <span className="text-[13px] text-[#5e5a78]">
                    PNG, JPEG or WebP from the official account · up to 8 MB
                  </span>
                </>
              )}
            </label>

            <Button onClick={run} disabled={!canRun} loading={busy}>
              {buttonLabel}
            </Button>
            {phase === "done" && (
              <Button
                variant="secondary"
                onClick={() => input.current?.click()}
              >
                Choose another image
              </Button>
            )}

            {!ready && (
              <p className="fn-msg">
                AI reading isn’t switched on for this site yet, so notices can’t
                be read right now.
              </p>
            )}
            {error && (
              <p className="fn-msg fn-msg-error" role="alert">
                {error}
              </p>
            )}

            <ol className="fn-steps" aria-label="Progress">
              {STEPS.map((label, i) => (
                <li
                  key={label}
                  className={steps[i] === "todo" ? "" : "fn-step-on"}
                >
                  <span
                    className={`fn-dot ${
                      steps[i] === "done"
                        ? "fn-dot-done"
                        : steps[i] === "active"
                          ? "fn-dot-active"
                          : ""
                    }`}
                    aria-hidden="true"
                  >
                    {i + 1}
                  </span>
                  {label}
                  <span className="sr-only">
                    {steps[i] === "done"
                      ? " (done)"
                      : steps[i] === "active"
                        ? " (in progress)"
                        : ""}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section
            className="fn-card fn-card-right"
            aria-labelledby="fn-events"
          >
            <div className="fn-head">
              <span id="fn-events" className="fn-label">
                2 · Events found
              </span>
              {phase === "done" && (
                <Chip tone="blush">Read by AI · check the original</Chip>
              )}
            </div>

            {phase !== "done" && (
              <div className="fn-empty">
                Nothing read yet. Events appear here with both KST and Thai
                time.
              </div>
            )}
            {phase === "done" && items.length === 0 && (
              <div className="fn-empty">
                The AI didn’t find any events in this image. Is it a schedule
                notice?
              </div>
            )}
            {phase === "done" && items.length > 0 && (
              <>
                <EventList items={items} jobId={jobId} />
                <div className="fn-actions">
                  {timed > 0 && jobId && (
                    <a
                      className="btn btn-primary"
                      href={`/api/fan/ics?job=${jobId}&i=all`}
                      download
                    >
                      Add all {timed} to calendar
                    </a>
                  )}
                  {isEditor && (
                    <Button
                      variant="secondary"
                      onClick={sendToSchedule}
                      loading={sending}
                      disabled={timed === 0}
                    >
                      Send to /schedule
                    </Button>
                  )}
                </div>
              </>
            )}
            {note && (
              <p className="fn-msg" role="status">
                {note}
              </p>
            )}
          </section>
        </div>

        <section className="fn-remind" aria-labelledby="fn-remind-title">
          <div className="fn-remind-text">
            <span className="fn-label fn-remind-label">Reminders</span>
            <span
              id="fn-remind-title"
              className="font-display text-[22px] font-bold"
            >
              Remind me before each event
            </span>
            <span className="text-sm text-[#d8d1ec]">
              {phase === "done" && timed > 0
                ? "Your choice is saved in Thai time. Sending isn’t switched on yet, so no push or LINE notice will arrive for now."
                : "Read a notice with dated events first, then pick when you want to be reminded."}
            </span>
          </div>
          <div className="fn-remind-btns">
            {REMINDERS.map((r) => (
              <button
                key={r.kind}
                type="button"
                className="fn-rbtn"
                aria-pressed={reminders.includes(r.kind)}
                disabled={
                  phase !== "done" || timed === 0 || reminderBusy !== null
                }
                onClick={() => toggleReminder(r.kind)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
