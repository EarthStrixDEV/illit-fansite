/** Release types. The same list is the CHECK constraint on `albums.album_type` in drizzle/0001_base.sql. */
export const ALBUM_TYPES = [
  "mini_album",
  "single_album",
  "digital_single",
  "japanese_single",
  "collab_ost",
  "promo_single",
] as const;

export type AlbumType = (typeof ALBUM_TYPES)[number];

export const ALBUM_TYPE_LABEL: Record<AlbumType, string> = {
  mini_album: "Mini album",
  single_album: "Single album",
  digital_single: "Digital single",
  japanese_single: "Japanese single",
  collab_ost: "Collab / OST",
  promo_single: "Promotional single",
};

/** The three tabs of the public discography: albums, singles, and collabs & promo. */
export type AlbumGroup = "album" | "single" | "other";

export function albumGroup(type: AlbumType): AlbumGroup {
  if (type === "mini_album" || type === "single_album") return "album";
  if (type === "digital_single" || type === "japanese_single") return "single";
  return "other";
}

export const ALBUM_GROUP_LABEL: Record<"all" | AlbumGroup, string> = {
  all: "All",
  album: "Albums",
  single: "Singles",
  other: "Collabs & promo",
};
