import type { WrappedData } from "@/lib/fan/wrapped";

/** Neutral sample numbers for the dev preview: no real fan, member or release data. */
export function sampleWrapped(size: "full" | "small"): WrappedData {
  const base: WrappedData = {
    v: 1,
    year: 2026,
    fandomName: "GLLIT",
    nickname: "Sample Fan",
    score: 0,
    rank: 1,
    fans: 1,
    activeDays: 0,
    logins: 0,
    liveAttended: 0,
    cardsAdded: 0,
    binder: { have: 0, want: 0, total: 10 },
    bias: null,
    fandom: { fans: 1, actions: 0 },
    images: [],
  };
  if (size === "small")
    return {
      ...base,
      score: 6,
      activeDays: 4,
      logins: 4,
      liveAttended: 1,
      cardsAdded: 1,
      fans: 3,
      rank: 2,
      fandom: { fans: 3, actions: 12 },
    };
  return {
    ...base,
    score: 96,
    rank: 3,
    fans: 120,
    activeDays: 64,
    logins: 58,
    liveAttended: 6,
    cardsAdded: 7,
    binder: { have: 7, want: 2, total: 10 },
    bias: { id: "sample", name: "Sample Member", color: "#FF8CC0", have: 2 },
    fandom: { fans: 120, actions: 5400 },
  };
}
