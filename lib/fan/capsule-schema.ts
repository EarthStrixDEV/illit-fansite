// Client-safe capsule constants and input schema (no database imports: the form, the API route and the tests share them).
import { z } from "zod";

export const MAX_BODY = 1000;
export const FANDOM_LABEL = "GLLIT";

/** Paper colors from the Capsule artboard. The ink on top is always dark, in light and dark mode alike. */
export const PAPERS = [
  { id: "sky", name: "Sky", color: "#DDF0FF" },
  { id: "blush", name: "Blush", color: "#FFE3F1" },
  { id: "lilac", name: "Lilac", color: "#EFE8FF" },
  { id: "lemon", name: "Lemon", color: "#FFF6C9" },
] as const;
export type PaperId = (typeof PAPERS)[number]["id"];

export const paperColor = (id: string): string =>
  PAPERS.find((p) => p.id === id)?.color ?? PAPERS[0].color;

export const EMPTY_ERROR = "Write a few words before sealing.";
export const TOO_LONG_ERROR = `Keep it to ${MAX_BODY.toLocaleString("en-US")} characters.`;

export const TO_KINDS = ["group", "self"] as const;
export type ToKind = (typeof TO_KINDS)[number];

/** "GLLIT" for a letter to the group, "Future me" for one to yourself. */
export const toLabel = (kind: string): string =>
  kind === "group" ? FANDOM_LABEL : "Future me";

/** Input of a new letter. The open date is never part of it: the server computes it. */
export const SealInput = z.object({
  toKind: z.enum(TO_KINDS),
  paper: z.enum(["sky", "blush", "lilac", "lemon"]),
  body: z
    .string()
    .max(MAX_BODY, TOO_LONG_ERROR)
    .refine((s) => s.trim().length > 0, EMPTY_ERROR),
  fanbookOptIn: z.boolean(),
});
export type SealInput = z.infer<typeof SealInput>;
