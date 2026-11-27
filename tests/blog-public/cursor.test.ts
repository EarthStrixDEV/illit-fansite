import { describe, expect, it } from "vitest";
import {
  cursorScope,
  decodeCursor,
  encodeCursor,
} from "@/lib/blog/public-cursor";

const key = {
  publishedAt: "2026-10-18T06:00:00.123456Z",
  id: "50000000-0000-4000-8000-000000000001",
};
const scope = cursorScope(null, null);

const forge = (body: unknown) =>
  Buffer.from(JSON.stringify(body), "utf8").toString("base64url");

describe("blog cursor", () => {
  it("round-trips the key for the scope it was issued for", () => {
    expect(decodeCursor(encodeCursor(key, scope), scope)).toEqual(key);
  });

  it("keeps microseconds exactly", () => {
    const decoded = decodeCursor(encodeCursor(key, scope), scope);
    expect(decoded?.publishedAt).toBe("2026-10-18T06:00:00.123456Z");
  });

  it("lower-cases the id", () => {
    const upper = { ...key, id: key.id.toUpperCase() };
    expect(decodeCursor(encodeCursor(upper, scope), scope)?.id).toBe(key.id);
  });

  it("is only valid for its own tag and search", () => {
    const cursor = encodeCursor(key, cursorScope("fun", "night"));
    expect(decodeCursor(cursor, cursorScope("fun", "night"))).toEqual(key);
    expect(decodeCursor(cursor, cursorScope("fun", null))).toBeNull();
    expect(decodeCursor(cursor, cursorScope(null, "night"))).toBeNull();
    expect(decodeCursor(cursor, cursorScope("trivia", "night"))).toBeNull();
  });

  it("rejects anything that is not exactly the cursor shape", () => {
    const good = { v: 1, f: scope, p: key.publishedAt, i: key.id };
    expect(decodeCursor(forge(good), scope)).toEqual(key);
    const cases: unknown[] = [
      { ...good, v: 2 },
      { ...good, extra: true },
      { ...good, p: "2026-10-18" },
      { ...good, p: "2026-13-45T00:00:00.000000Z" },
      { ...good, i: "not-a-uuid" },
      { ...good, i: `${key.id}'; drop table posts; --` },
      { ...good, f: 5 },
      { v: 1 },
      [],
      null,
      "text",
    ];
    for (const body of cases)
      expect(decodeCursor(forge(body), scope)).toBeNull();
  });

  it("rejects text that is not base64url JSON, and oversized cursors", () => {
    for (const text of ["", "!!", "a b", "e30", "not json", "%00"])
      expect(decodeCursor(text, scope)).toBeNull();
    expect(decodeCursor("a".repeat(701), scope)).toBeNull();
    expect(decodeCursor(forge({ v: 1 }).replace(/./, "*"), scope)).toBeNull();
  });
});
