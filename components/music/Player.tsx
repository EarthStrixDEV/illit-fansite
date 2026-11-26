import type { KeyboardEvent } from "react";
import { IconButton } from "@/components/ui/IconButton";
import type { PlayItem } from "@/lib/music/public-view";
import { NextIcon, PauseIcon, PlayIcon, PrevIcon, QueueIcon } from "./icons";

/** What the player shows for the selected item once the viewer has pressed play. Only official embeds, never a custom player. */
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
          className="music-player-frame"
        />
        <p className="music-player-note">
          {item.trackId && item.embed.kind === "album"
            ? "No track link yet, so this shows the whole release. "
            : ""}
          Use the Spotify player to start the music.
        </p>
      </>
    );
  }
  if (item.listenUrl) {
    return (
      <a
        href={item.listenUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-secondary w-full"
      >
        Listen on Spotify
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }
  return <p className="music-player-note">No official embed yet.</p>;
}

/**
 * Side panel on desktop, bottom dock on phones (the same element, laid out by CSS). Playback belongs to the official
 * Spotify embed, so there is no progress bar or elapsed time here, and no shuffle or repeat: the page cannot know
 * when a track ends. Play mounts the embed, pause removes it.
 */
export function Player({
  current,
  upNext,
  playing,
  canStep,
  queueOpen,
  message,
  onToggle,
  onStep,
  onSelect,
  onQueueToggle,
  onQueueClose,
}: {
  current: PlayItem;
  upNext: PlayItem[];
  playing: boolean;
  canStep: boolean;
  queueOpen: boolean;
  /** Spoken by the live region when the selection changes. */
  message: string;
  onToggle: () => void;
  onStep: (dir: 1 | -1) => void;
  onSelect: (key: string) => void;
  onQueueToggle: () => void;
  onQueueClose: () => void;
}) {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && queueOpen) {
      e.stopPropagation();
      onQueueClose();
    }
  };
  return (
    <aside
      aria-label="Player"
      className="music-player"
      data-playing={playing}
      data-queue-open={queueOpen}
      onKeyDown={onKeyDown}
    >
      <p role="status" aria-live="polite" className="sr-only">
        {message}
      </p>
      <div className="music-player-card">
        <div className="music-player-art" aria-hidden="true">
          <div
            className="music-player-vinyl"
            data-spin={playing}
            style={{
              background: `radial-gradient(circle, #1e1b3a 0 8%, rgba(255,255,255,.7) 9% 11%, transparent 12%), ${current.gradient}`,
            }}
          />
        </div>
        <div className="music-player-meta">
          <span className="music-player-kicker">
            {playing ? "Now playing" : "Selected"}
          </span>
          <span className="music-player-title">{current.title}</span>
          <span className="music-player-album">
            {current.trackId ? `ILLIT · ${current.albumTitle}` : "ILLIT"}
          </span>
        </div>
        <div className="music-player-stage">
          {playing ? (
            <Stage item={current} />
          ) : (
            <p className="music-player-note">
              The official Spotify player loads when you press play.
            </p>
          )}
        </div>
        <div className="music-player-controls">
          <IconButton
            label="Previous track"
            className="music-player-btn"
            disabled={!canStep}
            onClick={() => onStep(-1)}
          >
            <PrevIcon size={22} />
          </IconButton>
          <IconButton
            label={playing ? "Pause" : `Play ${current.title}`}
            className="music-player-btn music-player-play"
            onClick={onToggle}
          >
            {playing ? <PauseIcon size={24} /> : <PlayIcon size={24} />}
          </IconButton>
          <IconButton
            label="Next track"
            className="music-player-btn"
            disabled={!canStep}
            onClick={() => onStep(1)}
          >
            <NextIcon size={22} />
          </IconButton>
          <IconButton
            label="Up next"
            className="music-player-btn music-player-queue-toggle"
            aria-expanded={queueOpen}
            aria-controls="music-queue"
            onClick={onQueueToggle}
          >
            <QueueIcon size={20} />
          </IconButton>
        </div>
      </div>
      <div id="music-queue" className="music-queue sticker-card">
        <h2 className="music-queue-heading">Up next</h2>
        {upNext.length === 0 ? (
          <p className="px-2.5 pt-1 pb-2 text-sm text-muted">
            Nothing else is queued.
          </p>
        ) : (
          <ul role="list" className="m-0 list-none p-0">
            {upNext.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  className="music-qrow"
                  aria-label={`Play ${item.title} from ${item.albumTitle}`}
                  onClick={() => onSelect(item.key)}
                >
                  <span
                    aria-hidden="true"
                    className="block size-9 flex-none rounded-lg"
                    style={{ background: item.gradient }}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {item.title}
                  </span>
                  <span className="max-w-[40%] truncate text-xs text-muted">
                    {item.albumTitle}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
