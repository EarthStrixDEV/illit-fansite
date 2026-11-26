import { Button, LinkButton } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { formatDate } from "@/lib/members/public-view";
import type { MusicAlbum } from "@/lib/music/public-types";
import { ALBUM_TYPE_LABEL } from "@/lib/music/types";
import { Cover } from "./Cover";

/** The newest dated release: cover (or era gradient) with its credit, a Spotify link and "Add to queue". */
export function LatestRelease({
  album,
  onAddToQueue,
}: {
  album: MusicAlbum;
  onAddToQueue: () => void;
}) {
  const date = formatDate(album.releaseDate);
  const facts = [
    date,
    album.tracklistComplete && album.tracks.length > 0
      ? `${album.tracks.length} ${album.tracks.length === 1 ? "track" : "tracks"}`
      : null,
  ].filter(Boolean);
  return (
    <section
      aria-labelledby="latest-heading"
      className="flex flex-wrap items-center gap-x-10 gap-y-8"
    >
      <div className="music-hero-art">
        <span className="music-hero-vinyl" aria-hidden="true" />
        <Cover
          album={album}
          sizes="260px"
          priority
          className="absolute inset-0 rounded-[20px] border-[6px] border-white shadow-[8px_8px_0_#1e1b3a]"
        />
        {album.cover && (
          <Chip
            tone="white"
            className="absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] text-xs"
          >
            <span className="truncate">Cover: {album.cover.credit}</span>
          </Chip>
        )}
      </div>
      <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-2.5">
        <Chip tone="butter" className="-rotate-2 self-start">
          Latest · {ALBUM_TYPE_LABEL[album.albumType]}
        </Chip>
        <h2
          id="latest-heading"
          className="font-display text-[clamp(34px,5vw,52px)] leading-none font-black tracking-[-0.02em] [overflow-wrap:anywhere]"
        >
          {album.title}
        </h2>
        {facts.length > 0 && (
          <p className="text-base text-muted">{facts.join(" · ")}</p>
        )}
        <div className="flex flex-wrap gap-3 pt-2">
          {album.spotifyUrl && (
            <LinkButton
              href={album.spotifyUrl}
              target="_blank"
              className="max-sm:flex-1"
            >
              Play on Spotify
              <span className="sr-only"> (opens in a new tab)</span>
            </LinkButton>
          )}
          <Button
            variant="secondary"
            onClick={onAddToQueue}
            className="max-sm:flex-1"
          >
            Add to queue
          </Button>
        </div>
      </div>
    </section>
  );
}
