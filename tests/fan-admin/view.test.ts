import { describe, expect, it } from "vitest";
import {
  cardBody,
  countdownBody,
  countdownDirty,
  countdownToDraft,
  emptyCard,
  emptyCountdown,
  emptyItem,
  emptyRoom,
  itemBody,
  roomBody,
  roomToDraft,
  suggestRoom,
  validateCard,
  validateCountdown,
  validateItem,
  validateRoom,
} from "@/lib/fan/admin-draft";
import {
  MAX_TEASERS,
  RECENT_DAYS,
  cardReferenceProblem,
  countdownIssues,
  countdownPhase,
  fromStoredRule,
  fromStoredTeasers,
  imageProblem,
  itemIssues,
  modelProblem,
  photocardIssues,
  publishProblem,
  roomIssues,
  roomPhase,
  ruleText,
  toStoredTeasers,
  whenLabel,
  type AdminCountdown,
} from "@/lib/fan/admin-view";

const NOW = new Date("2026-07-01T00:00:00.000Z");
const DAY = 24 * 3_600_000;
const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();

describe("media rules", () => {
  it("accepts a licensed image and refuses a missing, non-image or unlicensed file", () => {
    const ok = { mimeType: "image/webp", kind: "graphics", license: "own" };
    expect(imageProblem(ok)).toBeNull();
    expect(imageProblem(undefined)).toMatch(/no longer exists/);
    expect(imageProblem({ ...ok, mimeType: "application/pdf" })).toMatch(
      /not an image/,
    );
    expect(imageProblem({ ...ok, license: "todo" })).toMatch(/no license/);
  });

  it("accepts only a licensed .glb of kind models as a model", () => {
    const ok = {
      mimeType: "model/gltf-binary",
      kind: "models",
      license: "licensed",
    };
    expect(modelProblem(ok)).toBeNull();
    expect(modelProblem(undefined)).toMatch(/no longer exists/);
    expect(modelProblem({ ...ok, kind: "graphics" })).toMatch(/not a .glb/);
    expect(modelProblem({ ...ok, mimeType: "image/webp" })).toMatch(
      /not a .glb/,
    );
    expect(modelProblem({ ...ok, license: "todo" })).toMatch(/no license/);
  });
});

describe("countdown rules", () => {
  it("lets a published countdown be at most RECENT_DAYS in the past", () => {
    const base = { status: "published" as const, title: "Sample" };
    expect(publishProblem({ ...base, targetAt: at(5 * DAY) }, NOW)).toBeNull();
    expect(
      publishProblem({ ...base, targetAt: at(-(RECENT_DAYS - 1) * DAY) }, NOW),
    ).toBeNull();
    expect(
      publishProblem({ ...base, targetAt: at(-(RECENT_DAYS + 1) * DAY) }, NOW),
    ).toMatch(/future/);
  });

  it("ignores drafts and needs a title to publish", () => {
    expect(
      publishProblem(
        { status: "draft", title: "", targetAt: at(-90 * DAY) },
        NOW,
      ),
    ).toBeNull();
    expect(
      publishProblem(
        { status: "published", title: "  ", targetAt: at(DAY) },
        NOW,
      ),
    ).toMatch(/title/);
  });

  it("checks title, target and teasers that are present", () => {
    expect(countdownIssues({})).toEqual([]);
    expect(countdownIssues({ title: " " })).toEqual([
      { field: "title", message: "Add a title" },
    ]);
    expect(countdownIssues({ title: "x".repeat(121) })[0].field).toBe("title");
    expect(countdownIssues({ targetAt: "nope" })[0].field).toBe("targetAt");
    const teaser = { label: "A", unlockAt: at(DAY), mediaId: "m" };
    expect(
      countdownIssues({ teasers: Array(MAX_TEASERS + 1).fill(teaser) })[0]
        .message,
    ).toMatch(/at most/);
    expect(
      countdownIssues({ teasers: [{ ...teaser, label: " " }] })[0].message,
    ).toMatch(/needs a label/);
    expect(
      countdownIssues({ teasers: [{ ...teaser, unlockAt: "x" }] })[0].message,
    ).toMatch(/unlock time/);
  });

  it("stores teasers with the keys the database function reads, and skips malformed rows", () => {
    const teasers = [{ label: "A", unlockAt: at(DAY), mediaId: "media-1" }];
    const stored = toStoredTeasers(teasers);
    expect(stored).toEqual([
      { label: "A", unlock_at: at(DAY), media_id: "media-1" },
    ]);
    expect(fromStoredTeasers(stored)).toEqual(teasers);
    expect(
      fromStoredTeasers([
        null,
        "x",
        { label: "A" },
        { label: "B", unlock_at: "not a date", media_id: "m" },
        stored[0],
      ]),
    ).toEqual(teasers);
    expect(fromStoredTeasers({})).toEqual([]);
  });

  it("names the phase a countdown is in", () => {
    const c = (status: AdminCountdown["status"], ms: number) => ({
      status,
      targetAt: at(ms),
    });
    expect(countdownPhase(c("draft", DAY), NOW)).toBe("draft");
    expect(countdownPhase(c("published", DAY), NOW)).toBe("upcoming");
    expect(countdownPhase(c("published", -DAY), NOW)).toBe("recent");
    expect(countdownPhase(c("published", -30 * DAY), NOW)).toBe("past");
  });

  it("shows a time in Seoul and Bangkok", () => {
    expect(whenLabel("2026-07-25T09:00:00.000Z")).toBe(
      "Sat, Jul 25, 18:00 KST · 16:00 ICT",
    );
  });
});

describe("live room rules", () => {
  it("needs the room to close after it opens and slow mode in range", () => {
    expect(
      roomIssues({ opensAt: at(0), closesAt: at(DAY), slowModeSec: 5 }),
    ).toEqual([]);
    expect(roomIssues({ opensAt: at(DAY), closesAt: at(DAY) })[0]).toEqual({
      field: "closesAt",
      message: "The room must close after it opens",
    });
    expect(roomIssues({ slowModeSec: 61 })[0].field).toBe("slowModeSec");
    expect(roomIssues({ slowModeSec: -1 })[0].field).toBe("slowModeSec");
    expect(roomIssues({ slowModeSec: 1.5 })[0].field).toBe("slowModeSec");
    expect(roomIssues({ slowModeSec: 0 })).toEqual([]);
  });

  it("names the phase of a room", () => {
    const room = { opensAt: at(DAY), closesAt: at(2 * DAY) };
    expect(roomPhase(room, NOW)).toBe("soon");
    expect(roomPhase(room, new Date(at(DAY + 1)))).toBe("open");
    expect(roomPhase(room, new Date(at(3 * DAY)))).toBe("closed");
  });
});

describe("photocard rules", () => {
  it("checks the version and the sort order", () => {
    expect(photocardIssues({ version: "A", sortOrder: 0 })).toEqual([]);
    expect(photocardIssues({ version: " " })[0].field).toBe("version");
    expect(photocardIssues({ version: "x".repeat(13) })[0].field).toBe(
      "version",
    );
    expect(photocardIssues({ version: "A/B" })[0].field).toBe("version");
    expect(photocardIssues({ sortOrder: -1 })[0].field).toBe("sortOrder");
    expect(photocardIssues({ sortOrder: 10_000 })[0].field).toBe("sortOrder");
  });

  it("needs a published album and member to publish a card", () => {
    const album = { title: "Sample One", status: "published" };
    const member = { stageName: "Member One", status: "published" };
    expect(cardReferenceProblem(album, member, "published")).toBeNull();
    expect(
      cardReferenceProblem({ ...album, status: "draft" }, member, "published"),
    ).toMatch(/Publish the album/);
    expect(
      cardReferenceProblem(album, { ...member, status: "draft" }, "published"),
    ).toMatch(/Publish the member/);
    // A draft card may point at drafts, but not at rows that are gone.
    expect(
      cardReferenceProblem({ ...album, status: "draft" }, member, "draft"),
    ).toBeNull();
    expect(cardReferenceProblem(undefined, member, "draft")).toMatch(/album/);
    expect(cardReferenceProblem(album, undefined, "draft")).toMatch(/member/);
  });
});

describe("room item rules", () => {
  it("checks slug, name, rule kind and count", () => {
    const ok = {
      slug: "desk-lamp",
      name: "Desk lamp",
      ruleKind: "card",
      ruleCount: 3,
    };
    expect(itemIssues(ok)).toEqual([]);
    expect(itemIssues({ slug: "Desk Lamp" })[0].field).toBe("slug");
    expect(itemIssues({ slug: "-lamp" })[0].field).toBe("slug");
    expect(itemIssues({ name: "  " })[0].field).toBe("name");
    expect(itemIssues({ ruleKind: "gacha" })[0].field).toBe("ruleKind");
    expect(itemIssues({ ruleCount: 0 })[0].field).toBe("ruleCount");
    expect(itemIssues({ ruleCount: 1.5 })[0].field).toBe("ruleCount");
    // The database check allows 1 to 9 digits.
    expect(itemIssues({ ruleCount: 999_999_999 })).toEqual([]);
    expect(itemIssues({ ruleCount: 1_000_000_000 })[0].field).toBe("ruleCount");
  });

  it("writes a rule in words and reads a stored rule defensively", () => {
    expect(ruleText("login", 1)).toBe("Sign in on 1 day");
    expect(ruleText("card", 3)).toBe("Collect 3 photocards");
    expect(ruleText("live_attend", 2)).toBe("Attend 2 live rooms");
    expect(fromStoredRule({ kind: "card", count: 8 })).toEqual({
      kind: "card",
      count: 8,
    });
    expect(fromStoredRule({ kind: "nope", count: "x" })).toEqual({
      kind: "login",
      count: 1,
    });
    expect(fromStoredRule(null)).toEqual({ kind: "login", count: 1 });
  });
});

describe("editor drafts", () => {
  it("turns a Bangkok wall-clock target into the right instant and shows the KST equivalent", () => {
    const draft = {
      ...emptyCountdown(),
      title: " Sample ",
      target: "2026-07-25T16:00",
    };
    const body = countdownBody(draft)!;
    expect(body.targetAt).toBe("2026-07-25T09:00:00.000Z");
    expect(body.title).toBe("Sample");
    expect(body.albumId).toBeNull();
    expect(whenLabel(body.targetAt)).toContain("18:00 KST");
  });

  it("round-trips a saved countdown to the same draft and body", () => {
    const saved: AdminCountdown = {
      id: "id",
      title: "Sample",
      kind: "release",
      targetAt: "2026-07-25T09:00:00.000Z",
      albumId: "album",
      teasers: [
        {
          label: "T",
          unlockAt: "2026-07-20T02:00:00.000Z",
          mediaId: "media",
        },
      ],
      status: "published",
      room: null,
    };
    const draft = countdownToDraft(saved);
    expect(draft.target).toBe("2026-07-25T16:00");
    expect(draft.teasers[0].unlock).toBe("2026-07-20T09:00");
    expect(countdownBody(draft)).toEqual({
      title: "Sample",
      kind: "release",
      targetAt: saved.targetAt,
      albumId: "album",
      teasers: saved.teasers,
      status: "published",
    });
    expect(countdownDirty(draft, countdownToDraft(saved))).toBe(false);
    expect(countdownDirty({ ...draft, title: "Other" }, draft)).toBe(true);
  });

  it("refuses a body while a time cannot be read", () => {
    expect(countdownBody(emptyCountdown())).toBeNull();
    const bad = {
      ...emptyCountdown(),
      target: "2026-07-25T16:00",
      teasers: [{ key: "k", label: "T", unlock: "", mediaId: "m" }],
    };
    expect(countdownBody(bad)).toBeNull();
  });

  it("validates a countdown draft the way the API does", () => {
    expect(validateCountdown(emptyCountdown(), NOW)).toMatchObject({
      any: true,
      title: "Add a title",
      target: "Choose the date and time",
    });
    const ok = {
      ...emptyCountdown(),
      title: "Sample",
      target: "2026-07-25T16:00",
    };
    expect(validateCountdown(ok, NOW).any).toBe(false);
    // Published, 8+ days in the past.
    expect(
      validateCountdown({ ...ok, status: "published" }, new Date("2026-09-01"))
        .target,
    ).toMatch(/future/);
    expect(
      validateCountdown(
        {
          ...ok,
          teasers: [{ key: "k", label: "", unlock: "", mediaId: "" }],
        },
        NOW,
      ).teasers,
    ).toMatch(/needs a label/);
  });

  it("suggests a room around the target and builds its body", () => {
    const suggestion = suggestRoom("2026-07-25T09:00:00.000Z");
    expect(suggestion).toEqual({
      opens: "2026-07-25T15:00",
      closes: "2026-07-25T17:00",
      slow: "5",
    });
    expect(roomBody(suggestion)).toEqual({
      opensAt: "2026-07-25T08:00:00.000Z",
      closesAt: "2026-07-25T10:00:00.000Z",
      slowModeSec: 5,
    });
    expect(roomToDraft(null)).toEqual(emptyRoom());
    expect(roomBody(emptyRoom())).toBeNull();
  });

  it("validates a room draft", () => {
    expect(validateRoom(emptyRoom())).toMatchObject({
      any: true,
      opens: "Choose when the room opens",
      closes: "Choose when the room closes",
    });
    expect(
      validateRoom({
        opens: "2026-07-25T16:00",
        closes: "2026-07-25T15:00",
        slow: "5",
      }).closes,
    ).toMatch(/close after/);
    expect(
      validateRoom({
        opens: "2026-07-25T15:00",
        closes: "2026-07-25T16:00",
        slow: "61",
      }).slow,
    ).toMatch(/0 to 60/);
    expect(
      validateRoom({
        opens: "2026-07-25T15:00",
        closes: "2026-07-25T16:00",
        slow: "",
      }).slow,
    ).toBeTruthy();
    expect(
      validateRoom({
        opens: "2026-07-25T15:00",
        closes: "2026-07-25T16:00",
        slow: "0",
      }).any,
    ).toBe(false);
  });

  it("validates card and item drafts", () => {
    expect(validateCard(emptyCard())).toMatchObject({
      any: true,
      albumId: "Choose an album",
      memberId: "Choose a member",
    });
    const card = { ...emptyCard("album"), memberId: "member", version: " B " };
    expect(validateCard(card).any).toBe(false);
    expect(cardBody(card)).toMatchObject({ version: "B", imageId: null });
    expect(cardBody(emptyCard())).toBeNull();

    expect(validateItem(emptyItem())).toMatchObject({ any: true });
    const item = { ...emptyItem(), slug: "desk-lamp", name: "Desk lamp" };
    expect(validateItem(item).any).toBe(false);
    expect(itemBody(item)).toMatchObject({
      ruleKind: "login",
      ruleCount: 1,
      modelId: null,
    });
    expect(validateItem({ ...item, ruleCount: "" }).ruleCount).toBeTruthy();
    expect(validateItem({ ...item, ruleCount: "0" }).ruleCount).toBeTruthy();
  });
});
