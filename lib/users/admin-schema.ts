// Input rules for the admin Users API. Used by the route handlers (the trust boundary).
import { z } from "zod";
import { SEARCH_MAX, USER_ROLES } from "./admin-view";

/** A Neon Auth user id: any non-empty text. */
export const userIdSchema = z.string().min(1).max(200);

export const searchSchema = z
  .string()
  .trim()
  .max(SEARCH_MAX, "Search is too long");

/** PATCH body: change the role or the ban, one at a time. */
export const patchUserSchema = z
  .strictObject({
    role: z.enum(USER_ROLES).optional(),
    banned: z.boolean().optional(),
  })
  .refine(
    (v) => [v.role, v.banned].filter((x) => x !== undefined).length === 1,
    {
      error: "Send either role or banned, one change per request",
    },
  );
export type PatchUser = z.output<typeof patchUserSchema>;
