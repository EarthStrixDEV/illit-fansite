"use client";

import { useMemo, useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Star } from "@/components/ui/icons";
import type { MusicAlbum } from "@/lib/music/public-types";
import {
  buildQueue,
  eraEntries,
  insertNext,
  latestRelease,
  leadKey,
  musicVideos,
  sortAlbums,
  stepIndex,
  upNext,
  type MusicTab,
  type PlayItem,
} from "@/lib/music/public-view";
import { Discography } from "./Discography";
import { EraTimeline } from "./EraTimeline";
import { LatestRelease } from "./LatestRelease";
import { MusicVideos } from "./MusicVideos";
import { Player } from "./Player";
import { TrackList } from "./TrackList";

const UP_NEXT = 4;

const label = (item: PlayItem) =>
  item.trackId ? `${item.title} from ${item.albumTitle}` : item.title;

/**
 * The whole /music page body. It takes the releases through props, so the dev preview renders it with sample data.
 * This component owns the tab, the play queue and the player state; the sections only show what they are given.
 */
export function MusicBoard({ albums }: { albums: MusicAlbum[] }) {
  const sorted = useMemo(() => sortAlbums(albums), [albums]);
  const latest = useMemo(() => latestRelease(sorted), [sorted]);
  const videos = useMemo(() => musicVideos(sorted), [sorted]);
  const eras = useMemo(() => eraEntries(sorted), [sorted]);

  const [tab, setTab] = useState<MusicTab>("all");
  const [{ queue, index }, setQueue] = useState(() => {
    const queue = buildQueue(sorted);
    const first = latest
      ? queue.findIndex((q) => q.key === leadKey(latest))
      : 0;
    return { queue, index: Math.max(first, 0) };
  });
  const [playing, setPlaying] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [message, setMessage] = useState("");

  const current = queue[index] ?? null;
  // The track list keeps its editorial order even when "Add to queue" reorders what plays next.
  const trackList = useMemo(
    () => buildQueue(sorted).filter((q) => q.trackId),
    [sorted],
  );

  const select = (key: string) => {
    const i = queue.findIndex((q) => q.key === key);
    if (i < 0) return;
    setQueue({ queue, index: i });
    setPlaying(true);
    setQueueOpen(false);
    setMessage(`Now playing ${label(queue[i])}`);
  };

  const step = (dir: 1 | -1) => {
    const i = stepIndex(queue.length, index, dir);
    setQueue({ queue, index: i });
    setMessage(`${playing ? "Now playing" : "Selected"} ${label(queue[i])}`);
  };

  const toggle = () => {
    if (!current) return;
    setPlaying(!playing);
    setMessage(playing ? "Paused" : `Now playing ${label(current)}`);
  };

  const addLatestToQueue = () => {
    const item = latest && queue.find((q) => q.key === leadKey(latest));
    if (!item) return;
    setQueue(insertNext(queue, index, item));
    setMessage(`Added ${label(item)} to the queue. It plays next.`);
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-10 pb-24 sm:px-6 sm:pt-12">
      <div className="music-layout">
        <div className="music-main">
          <header className="relative flex flex-col gap-2.5">
            <Star
              size={72}
              fill="#FFE66D"
              className="absolute top-0 right-[4%] max-sm:hidden motion-safe:animate-[spin_14s_linear_infinite]"
            />
            <h1 className="font-display text-[clamp(48px,7vw,88px)] leading-[0.95] font-black tracking-[-0.03em]">
              The{" "}
              <span className="inline-block -rotate-2 rounded-2xl bg-pop px-3.5 text-[#1e1b3a]">
                music
              </span>
            </h1>
            <p className="max-w-[56ch] text-[17px] leading-relaxed text-muted">
              Every EP, single and collab. Playback always goes through official
              Spotify and YouTube embeds.
            </p>
          </header>

          {sorted.length === 0 ? (
            <EmptyState>Releases are coming soon.</EmptyState>
          ) : (
            <>
              {latest && (
                <LatestRelease album={latest} onAddToQueue={addLatestToQueue} />
              )}
              <Discography
                albums={sorted}
                tab={tab}
                onTab={setTab}
                currentSlug={current?.albumSlug ?? null}
                onPlay={(album) => select(leadKey(album))}
              />
              <TrackList
                items={trackList}
                currentKey={current?.key ?? null}
                onPlay={select}
              />
              <MusicVideos videos={videos} />
              <EraTimeline albums={eras} />
            </>
          )}
        </div>

        {current && (
          <Player
            current={current}
            upNext={upNext(queue, index, UP_NEXT)}
            playing={playing}
            canStep={queue.length > 1}
            queueOpen={queueOpen}
            message={message}
            onToggle={toggle}
            onStep={step}
            onSelect={select}
            onQueueToggle={() => setQueueOpen((v) => !v)}
            onQueueClose={() => setQueueOpen(false)}
          />
        )}
      </div>
    </div>
  );
}
