"use client";

import { useEffect, useRef, useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { youtubeEmbedUrl } from "@/lib/music/embed";
import type { MusicVideo } from "@/lib/music/public-view";
import { PlayIcon } from "./icons";

/** Thumbnail first: nothing is requested from YouTube until the viewer clicks. */
function VideoCard({ video }: { video: MusicVideo }) {
  const [loaded, setLoaded] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  // The button disappears when the player replaces it, so keyboard focus moves into the player.
  useEffect(() => {
    if (loaded) frame.current?.focus();
  }, [loaded]);
  return (
    <li className="music-mv">
      <div className="music-mv-frame" style={{ background: video.gradient }}>
        {loaded ? (
          <iframe
            ref={frame}
            src={youtubeEmbedUrl(video.youtubeId, { autoplay: true })}
            title={`${video.title} music video (YouTube)`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
          />
        ) : (
          <button
            type="button"
            className="music-mv-btn"
            aria-label={`Play ${video.title} music video`}
            onClick={() => setLoaded(true)}
          >
            <span className="music-mv-disc" aria-hidden="true">
              <PlayIcon size={26} />
            </span>
          </button>
        )}
      </div>
      <span className="flex flex-col">
        <span className="font-display text-lg font-extrabold">
          {video.title}
        </span>
        <span className="text-[13px] text-muted">{video.albumTitle}</span>
      </span>
    </li>
  );
}

export function MusicVideos({ videos }: { videos: MusicVideo[] }) {
  return (
    <section aria-labelledby="videos-heading">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2
          id="videos-heading"
          className="font-display text-[clamp(30px,4vw,40px)] font-extrabold"
        >
          Music videos
        </h2>
        <p className="text-[13px] text-muted">
          YouTube loads only when you press play.
        </p>
      </div>
      {videos.length === 0 ? (
        <EmptyState>
          No official music video links have been added yet.
        </EmptyState>
      ) : (
        <ul role="list" className="music-scroll">
          {videos.map((v) => (
            <VideoCard key={v.key} video={v} />
          ))}
        </ul>
      )}
    </section>
  );
}
