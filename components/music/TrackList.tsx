"use client";

import { useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatDuration } from "@/lib/music/duration";
import type { PlayItem } from "@/lib/music/public-view";

const PREVIEW = 8;

/**
 * Tracks, title tracks first and then the newest releases. This is an editorial order, not a popularity ranking.
 * A row selects the track in the player.
 */
export function TrackList({
  items,
  currentKey,
  onPlay,
}: {
  items: PlayItem[];
  currentKey: string | null;
  onPlay: (key: string) => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, PREVIEW);
  return (
    <section aria-labelledby="tracks-heading">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2
          id="tracks-heading"
          className="font-display text-[clamp(30px,4vw,40px)] font-extrabold"
        >
          Tracks
        </h2>
        <p className="text-[13px] text-muted">
          Title tracks first, then the newest releases.
        </p>
      </div>
      {items.length === 0 ? (
        <EmptyState>No tracklists have been added yet.</EmptyState>
      ) : (
        <>
          <ul role="list" className="sticker-card m-0 list-none p-2">
            {shown.map((item, i) => (
              <li key={item.key}>
                <button
                  type="button"
                  className="music-trow"
                  aria-label={`Play ${item.title} from ${item.albumTitle}`}
                  aria-current={item.key === currentKey ? "true" : undefined}
                  onClick={() => onPlay(item.key)}
                >
                  <span className="text-center font-display font-extrabold">
                    {i + 1}
                  </span>
                  <span
                    aria-hidden="true"
                    className="block size-11 rounded-[10px]"
                    style={{ background: item.gradient }}
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-[15px]">{item.title}</span>
                      {item.isTitleTrack && (
                        <span className="chip chip-butter h-6 flex-none text-xs">
                          Title track
                        </span>
                      )}
                    </span>
                    <span className="music-trow-sub truncate text-xs font-normal opacity-75">
                      {item.albumTitle}
                    </span>
                  </span>
                  <span className="music-trow-album truncate text-sm font-normal opacity-75">
                    {item.albumTitle}
                  </span>
                  <span className="text-right text-[13px] font-normal tabular-nums opacity-75">
                    {formatDuration(item.durationSec)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {items.length > PREVIEW && (
            <div className="mt-4">
              <button
                type="button"
                className="tab"
                aria-expanded={all}
                onClick={() => setAll((v) => !v)}
              >
                {all ? "Show fewer tracks" : `Show all ${items.length} tracks`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
