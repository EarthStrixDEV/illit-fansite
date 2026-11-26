// Shapes and rules shared by the admin Photo API and the Photo section of the media panel.
import type { MediaLicense } from "../media/types";
import type { PhotoKind } from "./types";

export const PHOTO_STATUSES = ["draft", "published", "archived"] as const;
export type PhotoStatus = (typeof PHOTO_STATUSES)[number];

export const PHOTO_STATUS_LABEL: Record<PhotoStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

/** A media file that is in Photo. `caption` is "" when there is none. */
export type AdminPhoto = {
  id: string;
  mediaId: string;
  memberIds: string[];
  albumId: string | null;
  kind: PhotoKind | null;
  caption: string;
  /** YYYY-MM-DD */
  takenOn: string | null;
  status: PhotoStatus;
  createdAt: string;
};

export type AdminPhotoResult = { photo: AdminPhoto | null };

/**
 * What stops a photo from being published: the file needs alt text, and a license other than TODO
 * (a file with an unknown license stays hidden on the live site anyway). Empty when nothing blocks.
 */
export function publishBlockers(file: {
  alt: string | null;
  license: MediaLicense | string;
}): string[] {
  const blockers: string[] = [];
  if (!file.alt?.trim()) blockers.push("Alt text is missing");
  if (file.license === "todo") blockers.push("License is still TODO");
  return blockers;
}

/** The sentence the API and the UI show when publishing is blocked. */
export const blockedMessage = (blockers: string[]) =>
  `Can’t publish yet: ${blockers.join(" · ").toLowerCase()}. Fix it in the file details above, or save as a draft.`;
