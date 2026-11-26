import { EmptyState } from "@/components/ui/EmptyState";
import type { MemberTrack } from "@/lib/members/public-types";

const year = (iso: string | null) => (iso ? iso.slice(0, 4) : null);

const linkClass =
  "inline-flex min-h-11 items-center rounded-full px-3 text-sm font-bold text-pop-ink underline underline-offset-2";

/** Tracks the member sings on, newest release first. Links go to the streaming pages the database holds. */
export function MemberTracks({
  tracks,
  name,
}: {
  tracks: MemberTrack[];
  name: string;
}) {
  return (
    <section
      aria-labelledby="tracks-heading"
      className="flex flex-wrap gap-8"
    >
      <div className="flex flex-[1_1_260px] flex-col gap-2.5">
        <h2
          id="tracks-heading"
          className="font-display text-[40px] leading-tight font-extrabold"
        >
          Featured songs
        </h2>
        <p className="text-[15px] leading-relaxed text-muted">
          Tracks {name} is credited on.
        </p>
      </div>
      <div className="flex-[999_1_520px]">
        {tracks.length === 0 ? (
          <EmptyState>No tracks listed for {name} yet.</EmptyState>
        ) : (
          <ul className="sticker-card m-0 list-none p-2.5">
            {tracks.map((track) => (
              <li
                key={track.id}
                className="grid min-h-[60px] grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3.5 rounded-[14px] px-3 py-2"
              >
                <span
                  aria-hidden="true"
                  className="block size-11 rounded-[10px]"
                  style={{ background: "var(--accent)" }}
                />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-2 font-bold">
                    {track.title}
                    {track.isTitleTrack && (
                      <span className="chip chip-butter h-6 text-xs">
                        Title track
                      </span>
                    )}
                  </span>
                  <span className="text-[13px] text-muted">
                    {[track.albumTitle, year(track.albumReleaseDate)]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="flex flex-wrap justify-end">
                  {track.spotifyUrl && (
                    <a
                      href={track.spotifyUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                      className={linkClass}
                    >
                      Spotify
                      <span className="sr-only">
                        : {track.title} (opens in a new tab)
                      </span>
                    </a>
                  )}
                  {track.youtubeUrl && (
                    <a
                      href={track.youtubeUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                      className={linkClass}
                    >
                      YouTube
                      <span className="sr-only">
                        : {track.title} (opens in a new tab)
                      </span>
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
