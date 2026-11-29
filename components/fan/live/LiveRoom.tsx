"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import {
  formatClock,
  isFlood,
  PREVIEW_SEC,
  roomPhase,
  type LiveApi,
  type RoomPhase,
} from "@/lib/fan/live-core";
import type { LiveCountdown, LiveRoomInfo } from "@/lib/fan/live-queries";
import { formatKstAndBangkok } from "@/lib/time";
import "@/styles/fan-live.css";
import { createLiveApi } from "./api-client";
import { ChatPanel } from "./ChatPanel";
import { useClockSelect } from "./roomClock";
import { useLiveRoom } from "./useLiveRoom";

export interface LiveRoomProps {
  countdown: LiveCountdown;
  /** null = no live_rooms row yet: the countdown and the flood still work, chat and cheers wait */
  room: LiveRoomInfo | null;
  signedIn: boolean;
  signInHref: string;
  fandomName: string;
  /** site_settings.fandom.color (validated #RRGGBB) */
  floodColor: string;
  serverNow: number;
  /** Replaces the /api/fan/live calls (the /kit-fan-live preview brings sample ones). */
  api?: LiveApi;
}

const fmt = (n: number) => n.toLocaleString("en-US");

/** Comeback waiting room: synced countdown, fandom-color flood in the last 10 s, cheers, chat and presence. */
export function LiveRoom({
  countdown,
  room,
  signedIn,
  signInHref,
  fandomName,
  floodColor,
  serverNow,
  api: apiOverride,
}: LiveRoomProps) {
  const roomId = room?.id ?? null;
  const api = useMemo(
    () => apiOverride ?? (roomId ? createLiveApi(roomId) : null),
    [apiOverride, roomId],
  );
  const live = useLiveRoom({
    serverNow,
    targetAt: countdown.targetAt,
    signedIn,
    initial: { cheers: room?.cheers ?? 0, online: room?.online ?? 0 },
    api: room ? api : null,
  });
  const { clock } = live;

  // "Preview the last 10 seconds": local only (never logs attendance), counts down from the click on the synced clock.
  const [previewFrom, setPreviewFrom] = useState<number | null>(null);
  const previewLeft = useClockSelect(clock, (now) =>
    previewFrom === null
      ? -1
      : Math.max(0, PREVIEW_SEC - Math.floor((now - previewFrom) / 1000)),
  );
  const previewing =
    previewFrom !== null && previewLeft !== null && previewLeft >= 0;
  const left = previewing ? previewLeft : live.secLeft;

  const phase = useClockSelect(clock, (now): RoomPhase | "none" =>
    room ? roomPhase(now, room.opensAt, room.closesAt) : "none",
  );
  const roomState: RoomPhase | null =
    phase === null || phase === "none" ? null : phase;

  const flood = isFlood(left);
  const done = left === 0;
  const clockFmt = left === null ? null : formatClock(left);
  const canCheer = signedIn && roomState === "open";
  const when = formatKstAndBangkok(countdown.targetAt);

  const label = done ? "It’s out" : flood ? "Final countdown" : "Counting down";
  const text = done
    ? "Go stream it. The room stays open a little longer."
    : flood
      ? `${fandomName} colors everywhere. Together now.`
      : `Release time ${when.label}`;
  const phaseNote =
    room && roomState === "before"
      ? `Chat and cheers open ${formatKstAndBangkok(room.opensAt).label}.`
      : room && roomState === "closed"
        ? "The room is closed. Thanks for waiting together."
        : "";

  return (
    <div
      className={`live-room ${flood ? "live-flood" : ""}`}
      style={{ "--room-flood": floodColor } as CSSProperties}
    >
      <div className="live-col">
        <div className="live-top">
          <div className="live-top-l">
            <Link href="/fan" className="live-back">
              ← {fandomName} hub
            </Link>
            <span className="live-lbl">Live · comeback waiting room</span>
            <h1 className="live-h1">{countdown.title} · waiting together</h1>
          </div>
          {room && (
            <div className="live-online">
              <span className="live-dot" aria-hidden="true" />
              <span className="live-online-num">{fmt(live.online)}</span>
              <span className="live-online-txt">{fandomName} in the room</span>
            </div>
          )}
        </div>

        <div className="live-grid">
          <section className="live-stage" aria-label="Countdown">
            <span className="live-lbl">{label}</span>
            <span
              className={`live-clock live-clock-${clockFmt?.size ?? "lg"} ${flood && !done ? "live-pulse" : ""}`}
              role="timer"
              aria-label={`Time until ${countdown.title}`}
            >
              {clockFmt ? clockFmt.text : "--:--"}
            </span>
            <p className="live-phase-text">{text}</p>
            <div className="live-actions">
              <Button
                onClick={() => setPreviewFrom(previewing ? null : clock.get())}
              >
                {previewing
                  ? "Back to the real countdown"
                  : "Preview the last 10 seconds"}
              </Button>
              {signedIn || !room ? (
                <Button
                  variant="secondary"
                  onClick={live.cheer}
                  disabled={!canCheer}
                >
                  Light up · {fmt(live.cheers)}
                </Button>
              ) : (
                <LinkButton href={signInHref} variant="secondary">
                  Sign in to light up · {fmt(live.cheers)}
                </LinkButton>
              )}
            </div>
            <p className="live-note">
              Every screen in the room turns {fandomName} color at the same
              moment. The MV itself plays on YouTube.
            </p>
            {phaseNote && (
              <p className="live-note" role="status">
                {phaseNote}
              </p>
            )}
            {!room && (
              <p className="live-note">
                The waiting room isn’t open yet. The countdown still runs here.
              </p>
            )}
            {live.offline && (
              <p className="live-note" role="status">
                Reconnecting to the room…
              </p>
            )}
          </section>

          <ChatPanel
            clock={clock}
            messages={live.messages}
            signedIn={signedIn}
            signInHref={signInHref}
            phase={roomState}
            slowModeSec={room?.slowModeSec ?? 5}
            lastSentAt={live.lastSentAt}
            canRead={live.canRead}
            send={live.sendMessage}
          />
        </div>

        <section className="live-cards" aria-label="About the room">
          <div className="live-card">
            <span className="live-lbl">After the drop</span>
            <span className="live-card-t">Streaming mission starts</span>
            <p className="live-card-d">
              Details follow the official announcement.
            </p>
          </div>
          <div className="live-card">
            <span className="live-lbl">Moderation</span>
            <span className="live-card-t">Slow mode on</span>
            <p className="live-card-d">
              One message every {room?.slowModeSec ?? 5}s, moderators can hide
              messages.
            </p>
          </div>
          <div className="live-card">
            <span className="live-lbl">Memory</span>
            <span className="live-card-t">“I was here” badge</span>
            <p className="live-card-d">
              Watch the countdown hit zero while signed in. It goes into your
              Wrapped and your room.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
