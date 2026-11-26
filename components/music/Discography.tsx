import { EmptyState } from "@/components/ui/EmptyState";
import { Tab, TabGroup } from "@/components/ui/Tab";
import type { MusicAlbum } from "@/lib/music/public-types";
import {
  filterByTab,
  MUSIC_TABS,
  releaseLine,
  type MusicTab,
} from "@/lib/music/public-view";
import { ALBUM_GROUP_LABEL } from "@/lib/music/types";
import { Cover } from "./Cover";
import { PlayIcon } from "./icons";

/** Release grid with the All / Albums / Singles / Collabs & promo tabs. A card selects the release in the player. */
export function Discography({
  albums,
  tab,
  onTab,
  currentSlug,
  onPlay,
}: {
  albums: MusicAlbum[];
  tab: MusicTab;
  onTab: (tab: MusicTab) => void;
  currentSlug: string | null;
  onPlay: (album: MusicAlbum) => void;
}) {
  const shown = filterByTab(albums, tab);
  return (
    <section aria-labelledby="discography-heading">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h2
          id="discography-heading"
          className="font-display text-[clamp(30px,4vw,40px)] font-extrabold"
        >
          Discography
        </h2>
        <TabGroup label="Release type">
          {MUSIC_TABS.map((t) => (
            <Tab key={t} selected={tab === t} onClick={() => onTab(t)}>
              {ALBUM_GROUP_LABEL[t]}
            </Tab>
          ))}
        </TabGroup>
      </div>
      <p className="sr-only" aria-live="polite">
        Showing {shown.length} of {albums.length} releases
      </p>
      {shown.length === 0 ? (
        <EmptyState>No releases in this group yet.</EmptyState>
      ) : (
        <ul
          role="list"
          className="m-0 grid list-none gap-x-5 gap-y-7 p-0 [grid-template-columns:repeat(auto-fill,minmax(min(150px,100%),1fr))]"
        >
          {shown.map((album, i) => (
            <li key={album.slug} className="min-w-0">
              <button
                type="button"
                className="music-alb"
                aria-label={`Play ${album.title}`}
                aria-current={album.slug === currentSlug ? "true" : undefined}
                onClick={() => onPlay(album)}
              >
                <span className="music-alb-art">
                  <span className="music-alb-vinyl" aria-hidden="true" />
                  <Cover
                    album={album}
                    sizes="(max-width: 640px) 45vw, 200px"
                    priority={i < 4}
                    className="music-alb-cover"
                  />
                  <span className="music-alb-play" aria-hidden="true">
                    <PlayIcon />
                  </span>
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-display text-lg leading-tight font-extrabold [overflow-wrap:anywhere]">
                    {album.title}
                  </span>
                  <span className="text-[13px] text-muted">
                    {releaseLine(album)}
                  </span>
                  {album.cover && (
                    <span className="text-xs text-muted">
                      Cover: {album.cover.credit}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
