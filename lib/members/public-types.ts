// Plain, JSON-safe data for the public Members pages. No Date objects: the cached read stores JSON.

/** A licensed image with the credit that must be shown next to it. */
export type MemberImage = {
  url: string;
  alt: string;
  credit: string;
  width: number | null;
  height: number | null;
};

/** What the list page and the cards need. */
export type MemberSummary = {
  slug: string;
  stageName: string;
  nameNative: string | null;
  /** Fan-picked accent, always a valid `#rrggbb`. */
  colorHex: string;
  /** `YYYY-MM-DD` or null. */
  birthDate: string | null;
  nationality: string | null;
  /** Empty until an official profile lists them. */
  positions: string[];
  avatar: MemberImage | null;
  /** The first fact's text, for the card's fact strip. */
  fact: string | null;
};

export type MemberFact = {
  id: string;
  label: string;
  value: string;
  /** http(s) URL of the source, or null when the database has none. */
  sourceUrl: string | null;
};

export type MemberTrack = {
  id: string;
  title: string;
  trackNo: number;
  isTitleTrack: boolean;
  albumSlug: string;
  albumTitle: string;
  /** `YYYY-MM-DD` or null. */
  albumReleaseDate: string | null;
  spotifyUrl: string | null;
  youtubeUrl: string | null;
};

export type MemberPost = {
  slug: string;
  title: string;
  excerpt: string | null;
  /** ISO timestamp. */
  publishedAt: string;
  readMinutes: number | null;
};

export type MemberPhoto = {
  id: string;
  caption: string | null;
  image: MemberImage;
};

export type MemberProfile = MemberSummary & {
  realName: string | null;
  bio: string | null;
  facts: MemberFact[];
  tracks: MemberTrack[];
  posts: MemberPost[];
  photos: MemberPhoto[];
};
