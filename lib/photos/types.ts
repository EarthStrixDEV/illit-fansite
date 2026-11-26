/** The five /photo layouts. `site_settings.photo_layout` holds the default one. */
export const PHOTO_LAYOUTS = [
  "mosaic",
  "masonry",
  "grid",
  "collage",
  "endless",
] as const;
export type PhotoLayout = (typeof PHOTO_LAYOUTS)[number];

export const PHOTO_LAYOUT_LABEL: Record<PhotoLayout, string> = {
  mosaic: "Mosaic",
  masonry: "Masonry",
  grid: "Grid",
  collage: "Collage",
  endless: "Endless",
};

export const DEFAULT_PHOTO_LAYOUT: PhotoLayout = "mosaic";

export const isPhotoLayout = (value: unknown): value is PhotoLayout =>
  typeof value === "string" &&
  (PHOTO_LAYOUTS as readonly string[]).includes(value);

/** The setting is JSON, so it can hold anything: fall back to the default instead of failing the page. */
export const photoLayoutFromSetting = (value: unknown): PhotoLayout =>
  isPhotoLayout(value) ? value : DEFAULT_PHOTO_LAYOUT;

/** Photo kinds. The same list is the CHECK constraint on `photos.kind` in drizzle/0001_base.sql. */
export const PHOTO_KINDS = [
  "concept_photo",
  "teaser",
  "jacket",
  "mv_still",
  "stage",
  "behind_the_scenes",
] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

export const PHOTO_KIND_LABEL: Record<PhotoKind, string> = {
  concept_photo: "Concept photo",
  teaser: "Teaser",
  jacket: "Jacket",
  mv_still: "MV still",
  stage: "Stage",
  behind_the_scenes: "Behind the scenes",
};
