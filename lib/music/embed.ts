// Playback only ever goes through the official Spotify and YouTube embeds. These helpers are the single place
// that decides which URLs are embeddable, so the admin form and the public player agree.

export type SpotifyRef = { kind: "track" | "album"; id: string };

/** Accepts open.spotify.com track and album links (also `/intl-xx/` and `/embed/` forms). Anything else is null. */
export function parseSpotifyUrl(input: string): SpotifyRef | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== "open.spotify.com")
    return null;
  const parts = url.pathname.split("/").filter(Boolean);
  while (parts[0] && (/^intl-[a-z]{2}$/.test(parts[0]) || parts[0] === "embed"))
    parts.shift();
  const [kind, id] = parts;
  if (
    (kind !== "track" && kind !== "album") ||
    !/^[A-Za-z0-9]{22}$/.test(id ?? "")
  )
    return null;
  return { kind, id };
}

export const spotifyEmbedUrl = (ref: SpotifyRef) =>
  `https://open.spotify.com/embed/${ref.kind}/${ref.id}`;

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/** The 11-character video id from a watch, youtu.be, embed, shorts or live link. Anything else is null. */
export function parseYouTubeUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  let id: string | null = null;
  if (url.hostname === "youtu.be") {
    id = url.pathname.split("/").filter(Boolean)[0] ?? null;
  } else if (YOUTUBE_HOSTS.has(url.hostname)) {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "watch") id = url.searchParams.get("v");
    else if (["embed", "shorts", "live"].includes(parts[0]))
      id = parts[1] ?? null;
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

/** youtube-nocookie.com does not set tracking cookies until the viewer plays the video. */
export const youtubeEmbedUrl = (id: string, { autoplay = false } = {}) =>
  `https://www.youtube-nocookie.com/embed/${id}${autoplay ? "?autoplay=1" : ""}`;
