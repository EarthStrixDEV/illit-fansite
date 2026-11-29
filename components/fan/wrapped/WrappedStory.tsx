"use client";

import { useState } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { cx } from "@/lib/cx";
import { bigFontSize, type WrappedSlide } from "@/lib/fan/wrapped";
import "@/styles/fan-wrapped.css";

export interface WrappedStoryProps {
  year: number;
  fandomName: string;
  nickname: string;
  slides: WrappedSlide[];
  fandom: { fans: number; actions: number };
  /** text for the "Post to X" intent */
  tweet: string;
  /** URL of the PNG of slide i for "Save as story image"; without it the button is disabled (dev preview) */
  imageHref?: (i: number) => string;
}

const Chevron = ({ d }: { d: string }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** Story slides with prev / next, progress bars, a thumbnail strip and the share buttons. State is only the slide index. */
export function WrappedStory({
  year,
  fandomName,
  nickname,
  slides,
  fandom,
  tweet,
  imageHref,
}: WrappedStoryProps) {
  const [i, setI] = useState(0);
  const [status, setStatus] = useState("");
  const n = slides.length;
  const slide = slides[i];
  // A Wrapped is private to its owner, so a shared link points at the public Fan Club hub.
  const shareUrl = () => `${window.location.origin}/fan`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl());
      setStatus("Link copied.");
    } catch {
      setStatus(
        `Could not copy. Copy the address of the ${fandomName} hub from your browser instead.`,
      );
    }
  };
  const postToX = () => {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweet)}&url=${encodeURIComponent(shareUrl())}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="wr-layout">
      <div className="wr-stage">
        <div
          key={slide.id}
          className="wr-slide"
          style={{ background: slide.bg, color: slide.ink }}
          role="group"
          aria-roledescription="slide"
          aria-label={`${slide.kicker}: ${slide.big}`}
        >
          <div className="wr-bars" aria-hidden="true">
            {slides.map((x, k) => (
              <span
                key={x.id}
                className="wr-bar"
                style={{
                  background:
                    k <= i ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.4)",
                }}
              />
            ))}
          </div>
          <div className="wr-copy">
            <span className="wr-lbl wr-kicker">{slide.kicker}</span>
            <span
              className="wr-big"
              style={{ fontSize: bigFontSize(slide.big) }}
            >
              {slide.big}
            </span>
            <span className="wr-line">{slide.line}</span>
            <span className="wr-subtext">{slide.sub}</span>
          </div>
          <div className="wr-foot">
            <span className="wr-sig">
              {fandomName} · {nickname}
            </span>
            <span className="wr-brand">ILLIT·{fandomName}</span>
          </div>
        </div>
        <div className="wr-nav">
          <IconButton
            label="Previous card"
            onClick={() => setI((v) => (v + n - 1) % n)}
          >
            <Chevron d="M15 5l-7 7 7 7" />
          </IconButton>
          <span className="wr-pos" aria-live="polite">
            {i + 1} / {n}
          </span>
          <IconButton
            label="Next card"
            onClick={() => setI((v) => (v + 1) % n)}
          >
            <Chevron d="M9 5l7 7-7 7" />
          </IconButton>
        </div>
      </div>

      <div className="wr-side">
        <section className="sticker-card wr-card" aria-label="All cards">
          <span className="wr-lbl">All cards</span>
          <div className="wr-thumbs">
            {slides.map((x, k) => (
              <button
                key={x.id}
                type="button"
                className={cx("wr-thumb", k === i && "wr-thumb-on")}
                style={{ background: x.bg }}
                aria-label={x.kicker}
                aria-current={k === i ? "true" : undefined}
                onClick={() => setI(k)}
              >
                <span className="wr-thumb-big" style={{ color: x.ink }}>
                  {x.big}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="sticker-card wr-card" aria-label="Share">
          <span className="wr-lbl">Share</span>
          <div className="wr-share-row">
            {imageHref ? (
              <LinkButton
                variant="primary"
                href={`${imageHref(i)}?download=1`}
                download
              >
                Save as story image
              </LinkButton>
            ) : (
              <Button variant="primary" disabled>
                Save as story image
              </Button>
            )}
            <Button variant="secondary" onClick={copyLink}>
              Copy link
            </Button>
            <Button variant="secondary" onClick={postToX}>
              Post to X
            </Button>
          </div>
          <span className="wr-status" role="status">
            {status}
          </span>
          <span className="wr-note">
            Images are 1080×1920. Rank cards show a percentile, never other
            fans’ names.
          </span>
        </section>

        <section
          className="sticker-card wr-card wr-fandom"
          aria-label="The whole fandom"
        >
          <span className="wr-lbl wr-fandom-lbl">The whole fandom</span>
          <span className="wr-fandom-title">
            {fandomName} together: {count(fandom.actions, "action")} from{" "}
            {count(fandom.fans, "fan")} in {year}
          </span>
          <span className="wr-fandom-text">
            Logins, live rooms and photocards added up. Streams are not tracked
            on this site, so they are not part of it.
          </span>
        </section>
      </div>
    </div>
  );
}
