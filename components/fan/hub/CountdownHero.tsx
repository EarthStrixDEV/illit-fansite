"use client";

import Image from "next/image";
import { LinkButton } from "@/components/ui/Button";
import type { HubCountdown } from "@/lib/fan/hub-types";
import { splitRemaining, teaserOpen } from "@/lib/fan/hub-view";
import { formatInZone, BANGKOK } from "@/lib/time";
import "@/styles/fan-hub.css";
import { useServerNow } from "./useServerNow";

const pad = (n: number) => String(n).padStart(2, "0");

function Lock() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

/**
 * The countdown hero. It ticks from the server's clock (`serverNow`), and each teaser slot opens at its own unlock
 * time. Without a countdown row it shows the computed anniversary; with nothing at all it says "TBA".
 */
export function CountdownHero({
  countdown,
  serverNow,
  when,
}: {
  countdown: HubCountdown | null;
  serverNow: number;
  /** "Thu, Mar 25, 00:00 KST, which is ... in Thailand (ICT)." */
  when: string | null;
}) {
  const now = useServerNow(serverNow);

  if (!countdown) {
    return (
      <section className="hub-hero" aria-labelledby="hub-hero-title">
        <div className="hub-hero-main">
          <span className="chip chip-ink">Countdown</span>
          <h1 id="hub-hero-title" className="hub-hero-title">
            Next comeback: TBA
          </h1>
          <p className="hub-hero-text">
            No date has been announced yet. When it is, this hero switches to
            the comeback countdown.
          </p>
        </div>
      </section>
    );
  }

  const left =
    now === null ? null : splitRemaining(Date.parse(countdown.targetAt), now);
  const units = [
    { label: "Days", value: left?.d },
    { label: "Hours", value: left?.h },
    { label: "Min", value: left?.m },
    { label: "Sec", value: left?.s },
  ];
  const credits = [
    ...new Set(
      countdown.teasers.flatMap((t) => (t.image ? [t.image.credit] : [])),
    ),
  ];

  return (
    <section className="hub-hero" aria-labelledby="hub-hero-title">
      <div className="hub-hero-main">
        <span className="chip chip-ink">Countdown</span>
        <h1 id="hub-hero-title" className="hub-hero-title">
          {countdown.title}
        </h1>
        {when && (
          <p className="hub-hero-text">
            {when}
            {countdown.kind === "fallback" && (
              <>
                {" "}
                Next comeback: <b>TBA</b>. When it’s announced, this hero
                switches to the comeback countdown.
              </>
            )}
          </p>
        )}
        {countdown.id && countdown.hasRoom && (
          <div className="hub-ctas">
            <LinkButton href={`/fan/live/${countdown.id}`}>
              Join the waiting room
            </LinkButton>
          </div>
        )}
      </div>
      <div className="hub-hero-side">
        <div
          className="hub-clock"
          role="timer"
          aria-label={`Time until ${countdown.title}`}
        >
          {units.map((u) => (
            <div key={u.label} className="hub-unit">
              <span className="hub-unit-num">
                {u.value === undefined ? "––" : pad(u.value)}
              </span>
              <span className="hub-lbl">{u.label}</span>
            </div>
          ))}
        </div>
        {left?.done && (
          <p className="hub-hero-note">The countdown has reached zero.</p>
        )}
        {countdown.teasers.length > 0 && (
          <>
            <ul className="hub-teasers">
              {countdown.teasers.map((t, i) => {
                const open = now !== null && teaserOpen(t, now);
                return (
                  <li key={i} className={`hub-teaser${open ? " is-open" : ""}`}>
                    {open && t.image && (
                      <Image
                        src={t.image.url}
                        alt={t.image.alt}
                        fill
                        sizes="88px"
                        className="hub-teaser-img"
                      />
                    )}
                    {!open && <Lock />}
                    <span className="hub-teaser-label">{t.label}</span>
                    {!open && t.unlockAt && (
                      <span className="hub-teaser-date">
                        {formatInZone(t.unlockAt, BANGKOK, "date")}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="hub-hero-note">
              Teasers unlock on the real release schedule (Thai time).
              {credits.length > 0 && <> Images: {credits.join(", ")}.</>}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
