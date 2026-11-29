import type { CapsuleStudioProps } from "./CapsuleStudio";

/** Neutral sample content for the dev preview (/kit-fan-capsule): no real member, quote or fact. */
export const SAMPLE_OPEN_AT = "2027-03-24T15:00:00Z"; // Mar 25, 2027 00:00 KST

export type PreviewOptions = {
  /** No letters yet, no opened letters. */
  empty: boolean;
  /** Show the "Opened letters" list. */
  opened: boolean;
  /** The first seal attempt fails (the second works). */
  fail: boolean;
};

export function sampleProps(
  o: PreviewOptions,
): Omit<CapsuleStudioProps, "seal"> {
  return {
    nickname: "Sample Fan",
    anniversary: "3rd",
    openLabel: "Mar 25, 2027",
    whenText:
      "00:00 KST on Mar 25, 2027, which is Mar 24, 2027, 22:00 in Thailand (ICT)",
    daysLeft: 118,
    fandomCount: o.empty ? 0 : 1284,
    shelf: o.empty
      ? []
      : [
          {
            id: "s1",
            toKind: "group",
            paper: "blush",
            sealedOn: "Mar 25, 2026",
            locked: true,
          },
          {
            id: "s2",
            toKind: "self",
            paper: "lemon",
            sealedOn: "Apr 30, 2026",
            locked: true,
          },
          {
            id: "s3",
            toKind: "group",
            paper: "sky",
            sealedOn: "Oct 12, 2026",
            locked: true,
          },
          ...(o.opened
            ? [
                {
                  id: "s0",
                  toKind: "self" as const,
                  paper: "lilac",
                  sealedOn: "Mar 2, 2025",
                  locked: false,
                },
              ]
            : []),
        ],
    opened:
      o.opened && !o.empty
        ? [
            {
              id: "o1",
              toKind: "self",
              paper: "lilac",
              body: "Dear me, if you are reading this, it has been a year.\nI hope you kept the habit of writing things down.",
              sealedOn: "Mar 2, 2025",
              openedOn: "Mar 25, 2026",
            },
          ]
        : [],
  };
}
