"use client";

import { useState } from "react";
import { LinkButton } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import {
  NextIcon,
  PauseIcon,
  PlayIcon,
  PrevIcon,
} from "@/components/music/icons";
import { formatDuration } from "@/lib/music/duration";
import { stepIndex, type PlayItem } from "@/lib/music/public-view";
import "@/styles/home.css";
import { SectionHeader } from "./SectionHeader";

/** What the widget shows once play is pressed: the official Spotify embed, a link out, or an honest "no embed yet". */
function Stage({ item }: { item: PlayItem }) {
  if (item.embed) {
    return (
      <>
        <iframe
          // A new key remounts the frame, so changing track never leaves the old embed behind.
          key={item.embed.url}
          src={item.embed.url}
          title={`Spotify player: ${item.title}`}
          height={152}
          allow="encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
          className="w-full rounded-xl border-0"
        />
        <p className="m-0 text-center text-xs opacity-75">
          Use the Spotify player to start the music.
        </p>
      </>
    );
  }
  if (item.listenUrl) {
    return (
      <LinkButton
        href={item.listenUrl}
        target="_blank"
        variant="secondary"
        className="w-full"
      >
        Listen on Spotify
        <span className="sr-only"> (opens in a new tab)</span>
      </LinkButton>
    );
  }
  return (
    <p className="m-0 text-center text-xs opacity-75">No official embed yet.</p>
  );
}

/**
 * "Title tracks": the title tracks of published releases, newest first. Playback is only ever the official
 * Spotify embed (mounted on play, removed on pause); there is no audio of our own and no ranking.
 */
export function TitleTracks({ items }: { items: PlayItem[] }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const current = items[index] ?? items[0];
  if (!current) return null;

  const step = (dir: 1 | -1) => setIndex(stepIndex(items.length, index, dir));
  const canStep = items.length > 1;

  return (
    <section id="music" aria-labelledby="home-music-heading">
      <SectionHeader
        id="home-music-heading"
        title="Title tracks"
        href="/music"
        linkLabel="See all music"
      />
      <div className="flex flex-wrap items-stretch gap-6">
        <div className="flex max-w-[380px] flex-[1_1_300px] flex-col justify-between gap-[18px] rounded-[28px] bg-[#1e1b3a] p-6 text-white shadow-[8px_8px_0_var(--pop)]">
          <div className="flex items-center gap-[18px]">
            <div
              aria-hidden="true"
              className="home-vinyl"
              data-spin={playing}
              style={{
                background: `radial-gradient(circle, #1e1b3a 0 8%, rgba(255,255,255,.7) 9% 11%, transparent 12%), ${current.gradient}`,
              }}
            />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-xs font-bold tracking-[0.1em] text-[#ff8cc0] uppercase">
                {playing ? "Now playing" : "Selected"}
              </span>
              <span className="font-display text-2xl leading-[1.1] font-extrabold [overflow-wrap:anywhere]">
                {current.title}
              </span>
              <span className="text-[13px] opacity-80">
                {current.albumTitle}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-2.5">
            {playing ? (
              <Stage item={current} />
            ) : (
              <p className="m-0 text-center text-xs opacity-75">
                The official Spotify player loads when you press play.
              </p>
            )}
          </div>
          <div className="flex items-center justify-center gap-[18px]">
            <IconButton
              label="Previous track"
              disabled={!canStep}
              onClick={() => step(-1)}
              className="border-0 bg-transparent text-white"
            >
              <PrevIcon size={22} />
            </IconButton>
            <IconButton
              label={playing ? "Pause" : `Play ${current.title}`}
              onClick={() => setPlaying((p) => !p)}
              className="size-16 border-0 bg-pop text-[#1e1b3a]"
            >
              {playing ? <PauseIcon size={24} /> : <PlayIcon size={24} />}
            </IconButton>
            <IconButton
              label="Next track"
              disabled={!canStep}
              onClick={() => step(1)}
              className="border-0 bg-transparent text-white"
            >
              <NextIcon size={22} />
            </IconButton>
          </div>
          <span className="text-center text-xs opacity-75">
            Playback via the official Spotify embed
          </span>
        </div>
        <div className="sticker-card min-w-0 flex-[999_1_480px] p-3">
          <ol className="m-0 list-none">
            {items.map((item, i) => (
              <li key={item.key}>
                <button
                  type="button"
                  className="home-trow"
                  aria-current={i === index}
                  aria-label={`Play ${item.title} from ${item.albumTitle}`}
                  onClick={() => {
                    setIndex(i);
                    setPlaying(true);
                  }}
                >
                  <span className="text-center font-display font-extrabold">
                    {i + 1}
                  </span>
                  <span
                    aria-hidden="true"
                    className="block size-11 rounded-[10px]"
                    style={{ background: item.gradient }}
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-[15px]">{item.title}</span>
                    <span className="truncate text-[13px] font-normal opacity-75">
                      {item.albumTitle}
                    </span>
                  </span>
                  <span className="text-[13px] font-normal opacity-75">
                    {formatDuration(item.durationSec)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <p className="mx-3 mt-2 mb-1 text-xs text-muted">
            The title track of each release, newest first. This is not a chart.
          </p>
        </div>
      </div>
    </section>
  );
}
