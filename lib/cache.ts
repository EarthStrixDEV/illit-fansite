import { revalidateTag } from "next/cache";

/** Cache tags for public pages (spec section 3). A CMS save revalidates the tags of what it changed. */
export const TAG = {
  home: "home",
  members: "members",
  member: (slug: string) => `member:${slug}`,
  music: "music",
  posts: "posts",
  post: (slug: string) => `post:${slug}`,
  events: "events",
  photos: "photos",
  city: "city",
  pages: "pages",
  settings: "settings",
  game: "game",
  /** Published Fan Club content for guests and the hub: countdowns, photocards, room items. */
  fan: "fan",
} as const;

/** Everything that shows Fan Club content: the hub, the binder grid and the room's item list. */
export const fanTags = () => [TAG.fan];

/** Everything that shows a member: the list, the home page strip and the member's own page. */
export const memberTags = (...slugs: string[]) => [
  TAG.members,
  TAG.home,
  ...slugs.map(TAG.member),
];

/** Everything that shows releases: /music and the home page. Member pages list tracks, so they carry TAG.music too. */
export const musicTags = () => [TAG.music, TAG.home];

/** Everything that shows events: /schedule and the home page's next-event strip. */
export const eventTags = () => [TAG.events, TAG.home];

/** Everything that shows photos: /photo, and member pages (their gallery carries TAG.photos too). */
export const photoTags = () => [TAG.photos];

/** Everything that shows a post: /blog, the home page's latest post and the post's own page. */
export const postTags = (...slugs: string[]) => [
  TAG.posts,
  TAG.home,
  ...slugs.map(TAG.post),
];

/** A tag is a known name, or a `member:slug` / `post:slug` page tag. */
export function isKnownTag(tag: string): boolean {
  const fixed = Object.entries(TAG)
    .filter(([, v]) => typeof v === "string")
    .map(([, v]) => v as string);
  return fixed.includes(tag) || /^(member|post):[a-z0-9][a-z0-9-]*$/.test(tag);
}

/**
 * Expires the tags now, so the next request renders fresh data (publishing shows up within one request).
 * Call it after the database write has committed.
 */
export function revalidate(tags: string[]): void {
  for (const tag of new Set(tags)) revalidateTag(tag, { expire: 0 });
}
