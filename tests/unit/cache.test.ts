import { describe, expect, it } from "vitest";
import { eventTags, isKnownTag, memberTags, TAG } from "@/lib/cache";

describe("cache tags", () => {
  it("accepts the fixed tags and page tags with a slug", () => {
    expect(isKnownTag("members")).toBe(true);
    expect(isKnownTag("home")).toBe(true);
    expect(isKnownTag("member:yunah")).toBe(true);
    expect(isKnownTag("post:daily-note-1")).toBe(true);
  });

  it("rejects anything else", () => {
    for (const tag of [
      "",
      "unknown",
      "member:",
      "member:UPPER",
      "member:a b",
      "member:../x",
      "post:",
      "Members",
    ]) {
      expect(isKnownTag(tag), tag).toBe(false);
    }
  });

  it("an event save touches the schedule and the home page", () => {
    expect(eventTags()).toEqual([TAG.events, TAG.home]);
  });

  it("a member save touches the list, the home page and the member's own page", () => {
    expect(memberTags("yunah")).toEqual([
      TAG.members,
      TAG.home,
      "member:yunah",
    ]);
    expect(memberTags()).toEqual([TAG.members, TAG.home]);
  });
});
