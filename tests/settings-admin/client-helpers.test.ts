import { describe, expect, it } from "vitest";
import { checkFooter } from "@/components/admin/settings/footer-check";
import { issueMap } from "@/components/admin/settings/issues";
import type { SettingIssue } from "@/lib/settings/admin-view";
import { SETTING_SCHEMAS } from "@/lib/settings/schema";

const issuesOf = (key: keyof typeof SETTING_SCHEMAS, value: unknown) => {
  const r = SETTING_SCHEMAS[key].safeParse(value);
  return r.success ? [] : (r.error.issues as SettingIssue[]);
};

describe("footer check", () => {
  const texts = [
    "Unofficial fan site, not affiliated with BELIFT LAB.",
    "unofficial site by fans",
    "Rights belong to BELIFT LAB.",
    "Fan site. All rights reserved.",
    "UNOFFICIAL, belift lab",
  ];
  it.each(texts)("agrees with the schema about %j", (text) => {
    const allOk = checkFooter(text).every((c) => c.ok);
    expect(SETTING_SCHEMAS.footer.safeParse({ text }).success).toBe(allOk);
  });

  it("says which half is missing", () => {
    expect(checkFooter("Rights belong to BELIFT LAB.")).toEqual([
      { label: "Says the site is unofficial", ok: false },
      { label: "Names BELIFT LAB", ok: true },
    ]);
  });
});

describe("issue messages", () => {
  it("keeps a message the schema wrote", () => {
    expect(issueMap(issuesOf("site_name", "  "))[""]).toBe(
      "Site name is required",
    );
    expect(issueMap(issuesOf("ai_prompt", "short"))[""]).toBe(
      "Write at least a sentence",
    );
    expect(
      issueMap(issuesOf("nav", [{ label: "Hi", href: "javascript:alert(1)" }]))[
        "0.href"
      ],
    ).toBe("Use a path like /music or an http(s) URL");
  });

  it("turns zod's stock size messages into plain ones, by field", () => {
    expect(issueMap(issuesOf("footer", { text: "" })).text).toBe("Required");
    expect(
      issueMap(
        issuesOf("social_links", [{ label: "", url: "https://x.test" }]),
      )["0.label"],
    ).toBe("Required");
    expect(issueMap(issuesOf("site_name", "x".repeat(81)))[""]).toBe(
      "Use 80 characters or fewer",
    );
    expect(issueMap(issuesOf("nav", []))[""]).toBe("Keep at least one link");
  });

  it("shows one problem per field", () => {
    const map = issueMap(issuesOf("footer", { text: "" }));
    expect(Object.keys(map)).toEqual(["text"]);
  });
});
