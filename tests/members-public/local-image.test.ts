import { describe, expect, it } from "vitest";
import { safeHttpUrl } from "@/lib/members/public-view";

describe("safeHttpUrl and the site's own pictures", () => {
  it("accepts a plain /images/... path and still accepts http(s)", () => {
    expect(safeHttpUrl("/images/commons/wonhee-2024-04.jpg")).toBe(
      "/images/commons/wonhee-2024-04.jpg",
    );
    expect(safeHttpUrl(" /images/commons/a.png ")).toBe(
      "/images/commons/a.png",
    );
    expect(safeHttpUrl("https://example.com/x.jpg")).toBe(
      "https://example.com/x.jpg",
    );
  });

  it("refuses traversal, queries, other site paths, protocol-relative and script URLs", () => {
    for (const bad of [
      "/images/../secret.png",
      "/images/commons/a.png?x=1",
      "/images/",
      "/other/a.png",
      "//evil.example/images/a.png",
      "javascript:alert(1)",
      "data:text/html,x",
      "images/commons/a.png",
      "",
    ]) {
      expect(safeHttpUrl(bad)).toBeNull();
    }
    expect(safeHttpUrl(null)).toBeNull();
  });
});
