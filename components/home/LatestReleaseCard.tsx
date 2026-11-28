import { LinkButton } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Cover } from "@/components/music/Cover";
import { formatDate } from "@/lib/members/public-view";
import type { MusicAlbum } from "@/lib/music/public-types";
import { ALBUM_TYPE_LABEL } from "@/lib/music/types";

/** The newest dated release: its licensed cover (or era gradient) with the credit, a Spotify link and a link to /music. */
export function LatestReleaseCard({ album }: { album: MusicAlbum }) {
  const meta = [
    ALBUM_TYPE_LABEL[album.albumType],
    formatDate(album.releaseDate),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <section
      aria-labelledby="home-latest-heading"
      className="sticker-card flex flex-wrap items-center gap-6 p-[18px]"
    >
      <div className="relative size-[140px] flex-none">
        <Cover
          album={album}
          sizes="140px"
          className="absolute inset-0 rounded-2xl"
        />
        {album.cover && (
          <Chip
            tone="white"
            className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] text-xs"
          >
            <span className="truncate">Cover: {album.cover.credit}</span>
          </Chip>
        )}
      </div>
      <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-1.5">
        <span className="text-[13px] font-bold tracking-[0.1em] text-pop-ink uppercase">
          Latest release
        </span>
        <h2
          id="home-latest-heading"
          className="m-0 font-display text-[clamp(28px,4vw,36px)] leading-[1.05] font-extrabold [overflow-wrap:anywhere]"
        >
          {album.title}
        </h2>
        {meta && <p className="m-0 text-[15px] text-muted">{meta}</p>}
      </div>
      <div className="flex flex-wrap gap-2.5">
        {album.spotifyUrl && (
          <LinkButton href={album.spotifyUrl} target="_blank">
            Play on Spotify
            <span className="sr-only"> (opens in a new tab)</span>
          </LinkButton>
        )}
        <LinkButton href="/music" variant="secondary">
          Release details
        </LinkButton>
      </div>
    </section>
  );
}
