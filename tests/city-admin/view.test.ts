import { describe, expect, it } from "vitest";
import {
  emptyDraft,
  isDirty,
  toBody,
  toDraft,
  validate,
} from "@/components/admin/settings/CityDraft";
import {
  eventLabel,
  gridPoint,
  linkLabel,
  memberLabel,
  modelProblem,
  normalizeLink,
  roundTenth,
  sortSpots,
  spotIssues,
  spotWarning,
  type AdminSpot,
  type SpotOptions,
} from "@/lib/city/admin-view";

const options: SpotOptions = {
  members: [
    { id: "m1", name: "Sample One", color: "#B8C8FF", status: "published" },
    { id: "m2", name: "Sample Two", color: "#FFC8D8", status: "draft" },
  ],
  events: [
    {
      id: "e1",
      title: "Sample Event",
      startsAt: "2030-01-15T10:00:00.000Z",
      status: "published",
    },
  ],
  posts: [{ id: "p1", title: "Sample Post", status: "draft" }],
  models: [],
};

const spot = (over: Partial<AdminSpot> = {}): AdminSpot => ({
  id: "s1",
  name: "Sample Spot",
  description: null,
  posX: 5,
  posY: 5,
  posZ: 0,
  scale: 1,
  colorHex: null,
  modelId: null,
  model: null,
  linkType: null,
  linkId: null,
  linkUrl: null,
  status: "draft",
  ...over,
});

describe("spotIssues", () => {
  it("finds nothing in a valid spot, and ignores fields that are left out", () => {
    expect(spotIssues(toBody({ ...emptyDraft(), name: "Sample" }))).toEqual([]);
    expect(spotIssues({})).toEqual([]);
  });

  it("checks the grid, the height and the scale, edges included", () => {
    const fields = (f: Partial<Parameters<typeof spotIssues>[0]>) =>
      spotIssues(f).map((i) => i.field);
    expect(fields({ posX: 0, posY: 10, posZ: 10, scale: 0.1 })).toEqual([]);
    expect(fields({ posX: -0.1 })).toEqual(["posX"]);
    expect(fields({ posY: 10.1 })).toEqual(["posY"]);
    expect(fields({ posZ: 10.1 })).toEqual(["posZ"]);
    expect(fields({ scale: 0.09 })).toEqual(["scale"]);
    expect(fields({ scale: 10.1 })).toEqual(["scale"]);
    expect(fields({ posX: NaN })).toEqual(["posX"]);
  });

  it("checks name and description lengths and the color", () => {
    expect(spotIssues({ name: " " })[0]).toMatchObject({ field: "name" });
    expect(spotIssues({ name: "x".repeat(61) })[0].message).toMatch(/60/);
    expect(spotIssues({ name: "x".repeat(60) })).toEqual([]);
    expect(spotIssues({ description: "x".repeat(201) })[0].message).toMatch(
      /200/,
    );
    expect(spotIssues({ colorHex: "#12345" })[0].field).toBe("colorHex");
    expect(spotIssues({ colorHex: "#aAbB09" })).toEqual([]);
  });

  it("needs a target for a published linked spot only", () => {
    const published = (f: Parameters<typeof spotIssues>[0]) =>
      spotIssues({ status: "published", ...f }).map((i) => i.field);
    expect(published({ linkType: "member", linkId: null })).toEqual(["linkId"]);
    expect(published({ linkType: "url", linkUrl: null })).toEqual(["linkUrl"]);
    expect(published({ linkType: "post", linkId: "p1" })).toEqual([]);
    expect(published({ linkType: null })).toEqual([]);
    expect(
      spotIssues({ status: "draft", linkType: "member", linkId: null }),
    ).toEqual([]);
    // Not enough is known in a PATCH that only sends the status.
    expect(spotIssues({ status: "published" })).toEqual([]);
  });

  it("checks the address only when the link is a URL", () => {
    expect(spotIssues({ linkType: "url", linkUrl: "//x.test" })[0].field).toBe(
      "linkUrl",
    );
    expect(
      spotIssues({ linkType: "url", linkUrl: "javascript:1" }),
    ).toHaveLength(1);
    expect(spotIssues({ linkType: "member", linkUrl: "javascript:1" })).toEqual(
      [],
    );
    expect(spotIssues({ linkType: "url", linkUrl: "/music" })).toEqual([]);
  });
});

describe("normalizeLink", () => {
  it("keeps only the part the type uses", () => {
    const f = { linkId: "a", linkUrl: "/x" };
    expect(normalizeLink({ linkType: null, ...f })).toEqual({
      linkType: null,
      linkId: null,
      linkUrl: null,
    });
    expect(normalizeLink({ linkType: "url", ...f })).toEqual({
      linkType: "url",
      linkId: null,
      linkUrl: "/x",
    });
    expect(normalizeLink({ linkType: "event", ...f })).toEqual({
      linkType: "event",
      linkId: "a",
      linkUrl: null,
    });
  });
});

describe("modelProblem", () => {
  it("accepts a licensed .glb and says why not otherwise", () => {
    expect(
      modelProblem({ mimeType: "model/gltf-binary", license: "own" }),
    ).toBeNull();
    expect(modelProblem({ mimeType: "image/webp", license: "own" })).toMatch(
      /not a \.glb/,
    );
    expect(
      modelProblem({ mimeType: "model/gltf-binary", license: "todo" }),
    ).toMatch(/no license/);
  });
});

describe("labels", () => {
  it("names the link target, or says it is missing", () => {
    expect(linkLabel(spot(), options)).toBe("No link");
    expect(linkLabel(spot({ linkType: "member", linkId: "m1" }), options)).toBe(
      "Member: Sample One",
    );
    expect(linkLabel(spot({ linkType: "event", linkId: "e1" }), options)).toBe(
      "Event: Sample Event",
    );
    expect(linkLabel(spot({ linkType: "post", linkId: "p1" }), options)).toBe(
      "Post: Sample Post",
    );
    expect(
      linkLabel(spot({ linkType: "url", linkUrl: "/music" }), options),
    ).toBe("URL: /music");
    expect(
      linkLabel(spot({ linkType: "member", linkId: "gone" }), options),
    ).toBe("Member: missing");
    expect(linkLabel(spot({ linkType: "member" }), options)).toBe(
      "Member: not chosen",
    );
  });

  it("marks drafts in the pickers", () => {
    expect(memberLabel(options.members[0])).toBe("Sample One");
    expect(memberLabel(options.members[1])).toBe("Sample Two (draft)");
    expect(eventLabel(options.events[0])).toBe("Sample Event · 2030-01-15");
  });

  it("warns about a published spot the live city will not show as set", () => {
    const published = (over: Partial<AdminSpot>) =>
      spotWarning(spot({ status: "published", ...over }), options);
    expect(published({})).toBeNull();
    expect(published({ linkType: "member", linkId: "m1" })).toBeNull();
    expect(published({ linkType: "member", linkId: "m2" })).toMatch(
      /link hidden/i,
    );
    expect(published({ linkType: "post", linkId: "p1" })).toMatch(
      /link hidden/i,
    );
    expect(published({ linkType: "url", linkUrl: "/x" })).toBeNull();
    expect(
      published({
        modelId: "x",
        model: { id: "x", name: "a.glb", credit: "c", license: "todo" },
      }),
    ).toMatch(/no license/i);
    expect(
      spotWarning(spot({ linkType: "member", linkId: "m2" }), options),
    ).toBeNull();
  });

  it("sorts by name, then id", () => {
    const names = sortSpots([
      spot({ id: "b", name: "Beta" }),
      spot({ id: "z", name: "Alpha" }),
      spot({ id: "a", name: "Alpha" }),
    ]).map((s) => s.id);
    expect(names).toEqual(["a", "z", "b"]);
  });
});

describe("map", () => {
  it("rounds to the 0.1 step", () => {
    expect(roundTenth(2.34)).toBe(2.3);
    expect(roundTenth(2.36)).toBe(2.4);
  });

  it("turns a pointer position into a grid point, clamped to the grid", () => {
    // The map is 10 units plus a 0.6 margin each side, 112 px wide: 10 px per unit, the grid starts at 6 px.
    expect(gridPoint(6, 6, 112)).toEqual({ x: 0, y: 0 });
    expect(gridPoint(106, 56, 112)).toEqual({ x: 10, y: 5 });
    expect(gridPoint(0, 112, 112)).toEqual({ x: 0, y: 10 });
    expect(gridPoint(31, 41, 112)).toEqual({ x: 2.5, y: 3.5 });
  });
});

describe("the editor's draft", () => {
  it("round-trips a saved spot", () => {
    const s = spot({
      description: "Sample",
      posX: 2.5,
      colorHex: "#B8C8FF",
      modelId: "x",
      linkType: "member",
      linkId: "m1",
      status: "published",
    });
    expect(toBody(toDraft(s))).toEqual({
      name: s.name,
      description: "Sample",
      posX: 2.5,
      posY: 5,
      posZ: 0,
      scale: 1,
      colorHex: "#B8C8FF",
      modelId: "x",
      linkType: "member",
      linkId: "m1",
      linkUrl: null,
      status: "published",
    });
  });

  it("trims, turns blanks into null, and drops the link part the type does not use", () => {
    const body = toBody({
      ...emptyDraft(),
      name: "  Sample  ",
      description: "   ",
      colorHex: " ",
      linkType: "url",
      linkId: "stale",
      linkUrl: " /music ",
    });
    expect(body).toMatchObject({
      name: "Sample",
      description: null,
      colorHex: null,
      linkType: "url",
      linkId: null,
      linkUrl: "/music",
    });
    expect(toBody({ ...emptyDraft(), linkUrl: "/stale" })).toMatchObject({
      linkType: null,
      linkUrl: null,
    });
  });

  it("reports a blank or half-typed number as an error, never as 0", () => {
    const errors = validate({ ...emptyDraft(), name: "Sample", posX: "" });
    expect(errors.posX).toMatch(/0 to 10/);
    expect(errors.any).toBe(true);
    expect(
      validate({ ...emptyDraft(), name: "Sample", scale: "abc" }).scale,
    ).toBeTruthy();
  });

  it("is valid when the rules are met, and flags each broken field", () => {
    expect(validate({ ...emptyDraft(), name: "Sample" }).any).toBe(false);
    const errors = validate({
      ...emptyDraft(),
      name: "",
      posY: "11",
      status: "published",
      linkType: "member",
    });
    expect(Object.keys(errors).sort()).toEqual([
      "any",
      "linkId",
      "name",
      "posY",
    ]);
  });

  it("knows when it changed", () => {
    expect(isDirty(emptyDraft(), emptyDraft())).toBe(false);
    expect(isDirty(emptyDraft(), { ...emptyDraft(), name: "x" })).toBe(true);
  });
});
