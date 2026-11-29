// Input rules for the admin Fan Club API. Used by the route handlers (the trust boundary).
import { z } from "zod";
import {
  COUNTDOWN_KINDS,
  FAN_STATUSES,
  MAX_TEASERS,
  MESSAGE_PAGE,
  RULE_COUNT_MAX,
  RULE_KINDS,
  SLOW_MODE_MAX,
  SORT_MAX,
  countdownIssues,
  itemIssues,
  photocardIssues,
  roomIssues,
} from "./admin-view";

/** An ISO 8601 instant with an offset ("2026-12-01T02:00:00.000Z"). */
const instant = z.iso.datetime({
  offset: true,
  error: "Use a valid date and time",
});

const trimmed = z.string().trim();
const status = z.enum(FAN_STATUSES);

/** Turns the shared rules into zod issues, each on its own field. */
const apply =
  <K extends string>(rules: (v: never) => { field: K; message: string }[]) =>
  (value: unknown, ctx: z.RefinementCtx) => {
    for (const { field, message } of rules(value as never))
      ctx.addIssue({ code: "custom", path: [field], message });
  };

// ---------------------------------------------------------------- countdowns

const teaser = z.object({
  label: trimmed,
  unlockAt: instant,
  mediaId: z.uuid("Choose an image for every teaser"),
});

const countdownFields = {
  title: trimmed,
  kind: z.enum(COUNTDOWN_KINDS),
  targetAt: instant,
  albumId: z.uuid().nullable(),
  teasers: z.array(teaser).max(MAX_TEASERS),
  status,
};

export const createCountdownSchema = z
  .object({
    ...countdownFields,
    albumId: countdownFields.albumId.default(null),
    teasers: countdownFields.teasers.default([]),
    status: status.default("draft"),
  })
  .superRefine(apply(countdownIssues));
export type CreateCountdown = z.output<typeof createCountdownSchema>;

/** PATCH body: any subset, at least one. The query layer runs the cross-field rules again on the saved result. */
export const patchCountdownSchema = z
  .object(countdownFields)
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    error: "Nothing to update",
  })
  .superRefine(apply(countdownIssues));
export type PatchCountdown = z.output<typeof patchCountdownSchema>;

// ---------------------------------------------------------------- live rooms

export const roomSchema = z
  .object({
    opensAt: instant,
    closesAt: instant,
    slowModeSec: z.number().int().min(0).max(SLOW_MODE_MAX),
  })
  .superRefine(apply(roomIssues));
export type RoomBody = z.output<typeof roomSchema>;

// ---------------------------------------------------------------- photocards

const cardFields = {
  albumId: z.uuid("Choose an album"),
  memberId: z.uuid("Choose a member"),
  version: trimmed,
  imageId: z.uuid().nullable(),
  sortOrder: z.number().int().min(0).max(SORT_MAX),
  status,
};

export const createPhotocardSchema = z
  .object({
    ...cardFields,
    imageId: cardFields.imageId.default(null),
    sortOrder: cardFields.sortOrder.default(0),
    status: status.default("draft"),
  })
  .superRefine(apply(photocardIssues));
export type CreatePhotocard = z.output<typeof createPhotocardSchema>;

export const patchPhotocardSchema = z
  .object(cardFields)
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    error: "Nothing to update",
  })
  .superRefine(apply(photocardIssues));
export type PatchPhotocard = z.output<typeof patchPhotocardSchema>;

export const photocardSetSchema = z.object({
  albumId: z.uuid("Choose an album"),
});

// ---------------------------------------------------------------- room items

const itemFields = {
  slug: trimmed,
  name: trimmed,
  ruleKind: z.enum(RULE_KINDS),
  ruleCount: z.number().int().min(1).max(RULE_COUNT_MAX),
  modelId: z.uuid().nullable(),
  status,
};

export const createItemSchema = z
  .object({
    ...itemFields,
    modelId: itemFields.modelId.default(null),
    status: status.default("draft"),
  })
  .superRefine(apply(itemIssues));
export type CreateItem = z.output<typeof createItemSchema>;

export const patchItemSchema = z
  .object(itemFields)
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    error: "Nothing to update",
  })
  .superRefine(apply(itemIssues));
export type PatchItem = z.output<typeof patchItemSchema>;

// ---------------------------------------------------------------- moderation

export const hideSchema = z.object({ isHidden: z.boolean() });

/** GET /messages query string. */
export const messagesQuerySchema = z.object({
  roomId: z.uuid(),
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(MESSAGE_PAGE).optional(),
});

export const idSchema = z.uuid();
/** `live_messages.id` is a bigint identity. */
export const messageIdSchema = z.coerce.number().int().positive();
