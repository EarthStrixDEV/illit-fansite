import { describe, expect, it } from "vitest";
import { DEFAULT_SPOT_COLOR, spotColor, spotLink } from "@/lib/city/types";

describe("spotLink", () => {
  it("builds a path for a published member, post and event, and nothing when the target is missing", () => {
    expect(
      spotLink({
        type: "member",
        url: null,
        member: { slug: "minju", name: "Minju" },
      }),
    ).toEqual({ href: "/members/minju", label: "Meet Minju", external: false });
    expect(
      spotLink({
        type: "post",
        url: null,
        post: { slug: "hello", title: "Hello" },
      }),
    ).toEqual({ href: "/blog/hello", label: "Hello", external: false });
    expect(
      spotLink({ type: "event", url: null, event: { title: "Sample show" } }),
    ).toEqual({ href: "/schedule", label: "Sample show", external: false });
    expect(spotLink({ type: "member", url: null, member: null })).toBeNull();
    expect(spotLink({ type: null, url: null })).toBeNull();
  });

  it("accepts a site path or an http(s) URL and refuses anything else", () => {
    expect(spotLink({ type: "url", url: "/music" })).toEqual({
      href: "/music",
      label: "Open",
      external: false,
    });
    expect(spotLink({ type: "url", url: "https://example.com/x" })).toEqual({
      href: "https://example.com/x",
      label: "Open",
      external: true,
    });
    for (const bad of [
      "javascript:alert(1)",
      "//evil.example",
      "data:text/html,x",
      "",
      "not a url",
    ]) {
      expect(spotLink({ type: "url", url: bad })).toBeNull();
    }
    expect(spotLink({ type: "url", url: null })).toBeNull();
  });
});

describe("spotColor", () => {
  it("prefers its own color, then the member's, then the default; ignores bad hex", () => {
    expect(spotColor("#112233", "#445566")).toBe("#112233");
    expect(spotColor(null, "#445566")).toBe("#445566");
    expect(spotColor("red", "#445566")).toBe("#445566");
    expect(spotColor(null, null)).toBe(DEFAULT_SPOT_COLOR);
    expect(spotColor(null)).toBe(DEFAULT_SPOT_COLOR);
  });
});
