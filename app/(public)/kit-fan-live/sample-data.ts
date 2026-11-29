import type { FeedMessage, FeedResponse, LiveApi } from "@/lib/fan/live-core";
import type { LiveCountdown, LiveRoomInfo } from "@/lib/fan/live-queries";

export interface PreviewOptions {
  guest: boolean;
  /** `?room=none`: a countdown with no waiting room yet */
  noRoom: boolean;
  /** `?state=before|open|closed`: where "now" sits in opens_at..closes_at */
  state: "before" | "open" | "closed";
  /** `?t=`: seconds from now to the countdown's end (default 40) */
  secondsToGo: number;
  /** `?slow=`: slow-mode seconds (default 5) */
  slowModeSec: number;
}

const HOUR = 3_600_000;

/** Generic sample countdown and room around `now`. Nothing here says anything about the real group. */
export function sampleView(
  now: number,
  o: PreviewOptions,
): { countdown: LiveCountdown; room: LiveRoomInfo | null } {
  const iso = (ms: number) => new Date(ms).toISOString();
  const [opens, closes] =
    o.state === "before"
      ? [now + HOUR, now + 3 * HOUR]
      : o.state === "closed"
        ? [now - 3 * HOUR, now - HOUR]
        : [now - HOUR, now + 2 * HOUR];
  return {
    countdown: {
      id: "00000000-0000-4000-8000-000000000001",
      title: "Sample comeback",
      kind: "comeback",
      targetAt: iso(now + o.secondsToGo * 1000),
    },
    room: o.noRoom
      ? null
      : {
          id: "00000000-0000-4000-8000-000000000002",
          opensAt: iso(opens),
          closesAt: iso(closes),
          slowModeSec: o.slowModeSec,
          cheers: 1284,
          online: 842,
        },
  };
}

const SAMPLE_LINES = [
  "Lightstick charged, ready.",
  "Who else is staying up for this?",
  "Streaming after, not just once!",
  "First comeback I’m here for live.",
  "The room color is so pretty.",
  "Ten more minutes, hold on.",
];

/**
 * A sample server in memory instead of /api/fan/live: one new sample message per poll, a small drift in the online
 * count, a cheer counter and the slow-mode rule of the real trigger.
 */
export function createSampleApi(o: PreviewOptions): LiveApi {
  const st = { polls: 0, cheers: 1284, nextId: 1000, lastSent: 0 };
  const log: FeedMessage[] = [];
  const say = (body: string, name: string, tone: number): FeedMessage => {
    const m: FeedMessage = {
      id: ++st.nextId,
      name,
      body,
      at: new Date().toISOString(),
      tone,
    };
    log.push(m);
    return m;
  };
  // A few messages are already there when the room loads.
  SAMPLE_LINES.slice(0, 3).forEach((l, i) => say(l, `Sample fan ${i + 1}`, i));

  return {
    async feed(after) {
      st.polls += 1;
      if (o.state === "open" && st.polls % 3 === 0) {
        const i = st.polls / 3;
        say(
          SAMPLE_LINES[i % SAMPLE_LINES.length],
          `Sample fan ${(i % 6) + 1}`,
          i,
        );
      }
      const messages = o.guest ? [] : log.filter((m) => m.id > after);
      return {
        serverNow: Date.now(),
        cheers: st.cheers,
        online: 842 + (st.polls % 7) * 3,
        canRead: !o.guest,
        messages,
      } satisfies FeedResponse;
    },
    async heartbeat() {
      return { online: 842 + (st.polls % 7) * 3 };
    },
    async send(body) {
      if (o.state !== "open") return { ok: false, reason: "closed" };
      if (Date.now() - st.lastSent < o.slowModeSec * 1000)
        return { ok: false, reason: "slow_mode" };
      st.lastSent = Date.now();
      return { ok: true, message: say(body, "You (sample)", 3) };
    },
    async cheer() {
      if (o.state !== "open") return null;
      st.cheers += 1;
      return { cheers: st.cheers };
    },
    async attend() {},
  };
}
