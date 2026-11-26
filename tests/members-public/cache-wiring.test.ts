import { afterEach, describe, expect, it, vi } from "vitest";

// Replace the cached-read helper with a recorder, so the test can read the tags each page registers.
vi.mock("@/lib/db/public", () => ({
  cachedRead: (
    name: string,
    tags: unknown,
    _read: unknown,
    empty: unknown,
  ) => ({
    name,
    tags,
    empty,
  }),
}));

import * as queries from "@/lib/members/public-queries";

type Registered = {
  tags: string[] | ((...args: string[]) => string[]);
  empty: unknown;
};
const registered = (fn: unknown) => fn as unknown as Registered;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("cache tags", () => {
  it("the list refreshes when a member is saved", () => {
    expect(registered(queries.getMemberList).tags).toEqual(["members"]);
  });

  it("a member page refreshes when its member, or any track, post or photo is saved", () => {
    const tags = registered(queries.getMemberProfile).tags as (
      s: string,
    ) => string[];
    expect(tags("yunah")).toEqual([
      "members",
      "member:yunah",
      "music",
      "posts",
      "photos",
    ]);
  });

  it("without a database a page reads as empty instead of failing", () => {
    expect(registered(queries.getMemberList).empty).toEqual([]);
    expect(registered(queries.getMemberProfile).empty).toBeNull();
  });
});

describe("generateStaticParams source", () => {
  it("returns no slugs when there is no database", async () => {
    vi.stubEnv("DATABASE_URL_APP", "");
    expect(await queries.listMemberSlugs()).toEqual([]);
  });
});
