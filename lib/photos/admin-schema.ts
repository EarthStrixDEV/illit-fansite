// Input rules for the admin Photo API. Used by the route handlers (the trust boundary).
import { z } from "zod";
import { PHOTO_STATUSES } from "./admin-view";
import { PHOTO_KINDS } from "./types";

const memberIds = z
  .array(z.uuid("Not a valid member id"))
  .max(20, "Too many members")
  .refine((ids) => new Set(ids).size === ids.length, "Duplicate member");

const fields = {
  memberIds,
  albumId: z.uuid("Not a valid album id").nullable(),
  kind: z.enum(PHOTO_KINDS).nullable(),
  caption: z.string().trim().max(500, "Caption is too long"),
  takenOn: z.iso.date("Use a date like 2026-11-30").nullable(),
  status: z.enum(PHOTO_STATUSES),
};

/** Every field is optional: PATCH changes only what is sent. */
export const patchPhotoSchema = z.object(fields).partial();
export type PatchPhoto = z.infer<typeof patchPhotoSchema>;

/** `mediaId` is required; anything left out starts as no members, no album, no kind, no caption, no date, draft. */
export const createPhotoSchema = patchPhotoSchema.extend({
  mediaId: z.uuid("Not a valid file id"),
});
export type CreatePhoto = z.infer<typeof createPhotoSchema>;

export const idSchema = z.uuid();
