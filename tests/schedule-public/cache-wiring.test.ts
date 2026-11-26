import { describe, expect, it, vi } from "vitest";

// Replace the cached-read helper with a recorder, so the test can read the tags the page registers.
vi.mock("@/lib/db/public", () => ({
  cachedRead: (
    name: string,
    tags: unknown,
    _read: unknown,
    empty: unknown,
  ) => ({ name, tags, empty }),
}));

import * as queries from "@/lib/schedule/public-queries";

type Registered = { tags: string[]; empty: unknown };
const registered = (fn: unknown) => fn as unknown as Registered;

describe("cache wiring", () => {
  it("the schedule page refreshes when an event or show is saved", () => {
    expect(registered(queries.getSchedule).tags).toEqual(["events"]);
  });

  it("without a database the page reads as an empty list instead of failing", () => {
    expect(registered(queries.getSchedule).empty).toEqual([]);
  });
});
