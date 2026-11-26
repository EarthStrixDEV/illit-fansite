import { describe, expect, it } from "vitest";
import {
  cursorScope,
  decodeCursor,
  encodeCursor,
  type CursorKey,
} from "@/lib/photos/public-cursor";

const key: CursorKey = {
  sortOrder: 2,
  takenOn: "2025-03-01",
  createdAt: "2026-01-01T00:00:00.000300Z",
  id: "30000000-0000-4000-8000-00000000002a",
};
const scope = cursorScope(null, null);
const body = (cursor: string) =>
  JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
const withBody = (cursor: string, patch: object) =>
  Buffer.from(JSON.stringify({ ...body(cursor), ...patch })).toString(
    "base64url",
  );

describe("photo cursor", () => {
  it("round-trips a key, including an undated photo and microseconds", () => {
    expect(decodeCursor(encodeCursor(key, scope), scope)).toEqual(key);
    const undated = { ...key, takenOn: null, sortOrder: -5 };
    expect(decodeCursor(encodeCursor(undated, scope), scope)).toEqual(undated);
  });

  it("is URL-safe text", () => {
    expect(encodeCursor(key, scope)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("rejects a cursor issued for other filters", () => {
    const cursor = encodeCursor(key, cursorScope("x-era", null));
    expect(decodeCursor(cursor, scope)).toBeNull();
    expect(decodeCursor(cursor, cursorScope("x-era", "ay"))).toBeNull();
    expect(decodeCursor(cursor, cursorScope("x-era", null))).toEqual(key);
  });

  it("rejects anything that is not exactly a cursor", () => {
    const good = encodeCursor(key, scope);
    const bad = [
      "",
      "garbage",
      "a b",
      "e30", // {}
      Buffer.from("[1]").toString("base64url"),
      "x".repeat(700),
      good + "!",
      withBody(good, { s: 1.5 }),
      withBody(good, { s: 2 ** 40 }),
      withBody(good, { t: "2025-13-01" }),
      withBody(good, { t: "2025-02-30" }),
      withBody(good, { c: "yesterday" }),
      withBody(good, { c: "2026-01-01T00:00:00Z" }),
      withBody(good, { i: "'; drop table photos; --" }),
      withBody(good, { v: 0 }),
      withBody(good, { z: true }),
    ];
    for (const cursor of bad)
      expect(decodeCursor(cursor, scope), cursor).toBeNull();
  });
});
