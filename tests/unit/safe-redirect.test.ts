import { describe, expect, it } from "vitest";
import { safeRedirect } from "@/lib/safe-redirect";

describe("safeRedirect", () => {
  it("keeps same-origin relative paths, query and hash included", () => {
    expect(safeRedirect("/admin/media?x=1")).toBe("/admin/media?x=1");
    expect(safeRedirect("/admin")).toBe("/admin");
    expect(safeRedirect("/events#today")).toBe("/events#today");
    expect(safeRedirect("/")).toBe("/");
  });

  it.each([
    ["protocol-relative", "//evil.com"],
    ["backslash after the slash", "/\\evil.com"],
    ["backslash anywhere", "/a\\b"],
    ["absolute https URL", "https://evil.com"],
    ["javascript scheme", "javascript:alert(1)"],
    ["data scheme", "data:text/html,<script>alert(1)</script>"],
    ["dot segments that collapse to //", "/a/..//evil.com"],
    ["encoded dot segments that collapse to //", "/a/%2e%2e//evil.com"],
    ["no leading slash", "admin"],
    ["leading space", " /admin"],
    ["tab inside the slashes", "/\t/evil.com"],
    ["newline", "/admin\nSet-Cookie: x=1"],
    ["NUL byte", "/admin\u0000"],
    ["DEL character", "/admin\u007f"],
    ["empty string", ""],
    ["too long", `/${"a".repeat(2048)}`],
  ])("rejects %s", (_name, input) => {
    expect(safeRedirect(input)).toBe("/");
  });

  it("falls back for missing and non-string values", () => {
    expect(safeRedirect(undefined)).toBe("/");
    expect(safeRedirect([])).toBe("/");
    expect(safeRedirect(null as unknown as string)).toBe("/");
    expect(safeRedirect(42 as unknown as string)).toBe("/");
    expect(safeRedirect({} as unknown as string)).toBe("/");
  });

  it("checks the first value of a repeated key", () => {
    expect(safeRedirect(["/admin", "//evil.com"])).toBe("/admin");
    expect(safeRedirect(["//evil.com", "/admin"])).toBe("/");
  });

  it("returns the caller's fallback instead of /", () => {
    expect(safeRedirect("//evil.com", "/admin")).toBe("/admin");
    expect(safeRedirect(undefined, "/admin")).toBe("/admin");
  });
});
