import { z } from "zod";
import { cleanNickname, NICKNAME_MAX } from "./hub-view";

const nickname = z.string().transform((raw, ctx) => {
  const v = cleanNickname(raw);
  if (v === null) {
    ctx.addIssue({
      code: "custom",
      message: `Use 1 to ${NICKNAME_MAX} characters, no line breaks`,
    });
    return z.NEVER;
  }
  return v;
});

/**
 * Body of `PUT /api/fan/profile`. Every field is optional but at least one must be present. Ids are checked against
 * published members and releases by the query, not here.
 */
export const profileBody = z
  .object({
    nickname: nickname.optional(),
    themeMode: z.enum(["bias", "era"]).optional(),
    biasMemberId: z.guid().nullable().optional(),
    eraAlbumId: z.guid().nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Nothing to save",
  });

export type ProfileBody = z.infer<typeof profileBody>;
