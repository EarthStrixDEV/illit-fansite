import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRoomClock } from "@/components/fan/live/roomClock";
import {
  CHEERS_PER_SEC,
  cooldownRemainingMs,
  createLimiter,
  FEED_HIDDEN_MS,
  FEED_MAX_BACKOFF_MS,
  FEED_VISIBLE_MS,
  FLOOD_SEC,
  formatClock,
  HEARTBEAT_MS,
  isAnonId,
  isFlood,
  isUuid,
  mergeMessages,
  ONLINE_WINDOW_SEC,
  pollDelayMs,
  refineOffset,
  roomPhase,
  secondsLeft,
  toneColor,
  toneOf,
  type FeedMessage,
} from "@/lib/fan/live-core";

afterEach(() => {
  vi.useRealTimers();
});

describe("polling cadence", () => {
  it("polls every 2 s while visible and every 10 s while hidden", () => {
    expect(pollDelayMs(true)).toBe(2_000);
    expect(pollDelayMs(false)).toBe(10_000);
    expect(FEED_VISIBLE_MS).toBe(2_000);
    expect(FEED_HIDDEN_MS).toBe(10_000);
  });

  it("backs off per consecutive failure and never passes the cap", () => {
    expect(pollDelayMs(true, 1)).toBe(4_000);
    expect(pollDelayMs(true, 2)).toBe(8_000);
    expect(pollDelayMs(true, 3)).toBe(16_000);
    expect(pollDelayMs(true, 4)).toBe(FEED_MAX_BACKOFF_MS);
    expect(pollDelayMs(false, 5)).toBe(FEED_MAX_BACKOFF_MS);
    expect(pollDelayMs(true, 999)).toBe(FEED_MAX_BACKOFF_MS);
    expect(pollDelayMs(true, -3)).toBe(2_000);
  });

  it("beats the presence heartbeat more than twice inside the database's online window", () => {
    expect(HEARTBEAT_MS).toBe(20_000);
    expect(HEARTBEAT_MS * 2).toBeLessThan(ONLINE_WINDOW_SEC * 1000);
  });

  it("uses the same online window as app.online_count() in the migration", () => {
    const sql = readFileSync(
      path.join(process.cwd(), "drizzle", "0002_fan.sql"),
      "utf8",
    );
    expect(sql).toContain(`interval '${ONLINE_WINDOW_SEC} seconds'`);
  });
});

describe("room window", () => {
  const opens = "2026-03-25T00:00:00.000Z";
  const closes = "2026-03-25T02:00:00.000Z";
  const at = (iso: string) => Date.parse(iso);

  it("is before, open (both ends included) and closed", () => {
    expect(roomPhase(at(opens) - 1, opens, closes)).toBe("before");
    expect(roomPhase(at(opens), opens, closes)).toBe("open");
    expect(roomPhase(at(closes), opens, closes)).toBe("open");
    expect(roomPhase(at(closes) + 1, opens, closes)).toBe("closed");
  });
});

describe("countdown clock", () => {
  it("rounds up so 00:01 shows until the very last moment, and never goes negative", () => {
    expect(secondsLeft(10_000, 0)).toBe(10);
    expect(secondsLeft(10_000, 9_001)).toBe(1);
    expect(secondsLeft(10_000, 10_000)).toBe(0);
    expect(secondsLeft(10_000, 99_000)).toBe(0);
  });

  it("floods at 10 seconds or less, not before, and not before mount", () => {
    expect(FLOOD_SEC).toBe(10);
    expect(isFlood(11)).toBe(false);
    expect(isFlood(10)).toBe(true);
    expect(isFlood(0)).toBe(true);
    expect(isFlood(null)).toBe(false);
  });

  it("formats MM:SS, HH:MM:SS and days", () => {
    expect(formatClock(0)).toEqual({ text: "00:00", size: "lg" });
    expect(formatClock(75)).toEqual({ text: "01:15", size: "lg" });
    expect(formatClock(3599)).toEqual({ text: "59:59", size: "lg" });
    expect(formatClock(3600)).toEqual({ text: "01:00:00", size: "md" });
    expect(formatClock(99 * 3600 + 59 * 60 + 59)).toEqual({
      text: "99:59:59",
      size: "md",
    });
    expect(formatClock(100 * 3600)).toEqual({
      text: "4d 04:00:00",
      size: "sm",
    });
    expect(formatClock(-5)).toEqual({ text: "00:00", size: "lg" });
  });
});

describe("slow-mode cooldown", () => {
  it("is zero before the first message and counts down from the last one", () => {
    expect(cooldownRemainingMs(null, 5, 1_000)).toBe(0);
    expect(cooldownRemainingMs(10_000, 5, 10_000)).toBe(5_000);
    expect(cooldownRemainingMs(10_000, 5, 12_500)).toBe(2_500);
    expect(cooldownRemainingMs(10_000, 5, 15_000)).toBe(0);
    expect(cooldownRemainingMs(10_000, 5, 99_000)).toBe(0);
    expect(cooldownRemainingMs(10_000, 0, 10_000)).toBe(0);
  });
});

describe("server clock offset", () => {
  it("takes the offset at the midpoint of the request", () => {
    // sent at 1000, answered at 1100, the server said 5050: its clock is 4000 ahead
    expect(refineOffset(null, 5_050, 1_000, 1_100)).toEqual({
      offset: 4_000,
      rtt: 100,
    });
  });

  it("keeps the sample with the smallest round trip", () => {
    const good = refineOffset(null, 5_020, 1_000, 1_040);
    expect(refineOffset(good, 9_999, 2_000, 2_900)).toBe(good);
    const better = refineOffset(good, 6_010, 2_000, 2_020);
    expect(better.rtt).toBe(20);
    expect(better.offset).toBe(4_000);
  });

  it("runs the room clock on the server's time, refined by the poll", () => {
    vi.useFakeTimers();
    vi.setSystemTime(500_000);
    const clock = createRoomClock(1_000_000); // the page said the server is 500 s ahead
    expect(clock.get()).toBe(0); // before anyone subscribes
    const stop = clock.subscribe(() => {});
    expect(clock.get()).toBe(1_000_000);
    vi.advanceTimersByTime(3_000);
    expect(clock.get()).toBe(1_003_000);
    // a poll sent at 503 000 and answered 40 ms later says the offset is really 498 s, not 500 s
    clock.sample(1_001_020, 503_000, 503_040);
    expect(clock.get()).toBe(1_001_000);
    // a slower answer does not replace the better sample
    clock.sample(9_999_999, 503_000, 503_900);
    expect(clock.get()).toBe(1_001_000);
    stop();
  });
});

describe("in-memory limiter", () => {
  it("allows `limit` hits per window per key and then refuses", () => {
    const l = createLimiter(CHEERS_PER_SEC, 1_000);
    expect(CHEERS_PER_SEC).toBe(5);
    for (let i = 0; i < 5; i++) expect(l.allow("alice", 10_000 + i)).toBe(true);
    expect(l.allow("alice", 10_500)).toBe(false);
    expect(l.allow("bob", 10_500)).toBe(true); // another key has its own window
    expect(l.allow("alice", 11_001)).toBe(true); // the first hit slid out
  });
});

describe("chat list", () => {
  const msg = (id: number): FeedMessage => ({
    id,
    name: "Sample",
    body: `m${id}`,
    at: "2026-03-25T00:00:00.000Z",
    tone: 0,
  });

  it("merges by id, keeps ascending order and drops duplicates", () => {
    const prev = [msg(1), msg(3)];
    expect(
      mergeMessages(prev, [msg(2), msg(3), msg(4)]).map((m) => m.id),
    ).toEqual([1, 2, 3, 4]);
    expect(mergeMessages(prev, [])).toBe(prev);
    expect(mergeMessages(prev, [msg(1)])).toBe(prev);
  });

  it("keeps only the newest `max`", () => {
    const many = Array.from({ length: 10 }, (_, i) => msg(i + 1));
    expect(mergeMessages([], many, 4).map((m) => m.id)).toEqual([7, 8, 9, 10]);
  });

  it("gives an author a stable color without exposing the id", () => {
    expect(toneOf("u-alice")).toBe(toneOf("u-alice"));
    expect(toneColor(toneOf("u-alice"))).toMatch(/^#[0-9a-f]{6}$/);
    expect(toneColor(-7)).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("ids", () => {
  it("accepts a uuid and an anonymous id, nothing else", () => {
    expect(isUuid("00000000-0000-4000-8000-000000000001")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid(null)).toBe(false);
    expect(isAnonId("0b1c2d3e-aaaa-bbbb-cccc-0123456789ab")).toBe(true);
    expect(isAnonId("short")).toBe(false);
    expect(isAnonId("has space in it, too long....")).toBe(false);
    expect(isAnonId(42)).toBe(false);
  });
});
