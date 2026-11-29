"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  HEARTBEAT_MS,
  mergeMessages,
  pollDelayMs,
  secondsLeft,
  type FeedMessage,
  type LiveApi,
  type SendResult,
} from "@/lib/fan/live-core";
import { getAnonId } from "./anon";
import { createRoomClock, useClockSelect, type RoomClock } from "./roomClock";

export interface LiveRoomOptions {
  /** Server time (ms) when the page rendered. */
  serverNow: number;
  /** ISO instant the countdown ends. */
  targetAt: string;
  signedIn: boolean;
  /** Counts from the server render, shown until the first poll answers. */
  initial: { cheers: number; online: number };
  /** The server calls. Null = the countdown has no room yet (clock only). */
  api: LiveApi | null;
}

export interface LiveRoomApi {
  clock: RoomClock;
  /** Whole seconds to the real target on the synced clock; null before mount. */
  secLeft: number | null;
  messages: FeedMessage[];
  cheers: number;
  online: number;
  /** false for guests (RLS hides the chat) and until the first poll answers */
  canRead: boolean;
  /** true while polls are failing */
  offline: boolean;
  /** Server-synced time of the last message this client sent (drives the slow-mode cooldown). */
  lastSentAt: number | null;
  sendMessage: (body: string) => Promise<SendResult>;
  cheer: () => void;
}

/**
 * The waiting room's live state behind one hook: short polling for chat, cheers and the online count (2 s visible, 10 s
 * hidden, backing off on failures), a presence heartbeat every 20 s, a server-synced clock and the attendance call at
 * t = 0. A realtime transport can replace the two loops below without changing what the UI reads.
 */
export function useLiveRoom(o: LiveRoomOptions): LiveRoomApi {
  const { api, signedIn } = o;
  const clock = useMemo(() => createRoomClock(o.serverNow), [o.serverNow]);
  const target = Date.parse(o.targetAt);
  const secLeft = useClockSelect(clock, (now) => secondsLeft(target, now));

  const [messages, setMessages] = useState<FeedMessage[]>([]);
  const [serverCheers, setServerCheers] = useState(o.initial.cheers);
  const [inflight, setInflight] = useState(0);
  const [online, setOnline] = useState(o.initial.online);
  const [canRead, setCanRead] = useState(false);
  const [offline, setOffline] = useState(false);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);

  // Poll loop.
  useEffect(() => {
    if (!api) return;
    const st = {
      stopped: false,
      after: 0,
      failures: 0,
      timer: undefined as ReturnType<typeof setTimeout> | undefined,
    };
    const poll = async () => {
      clearTimeout(st.timer);
      const sentAt = Date.now();
      try {
        const feed = await api.feed(st.after);
        if (st.stopped) return;
        clock.sample(feed.serverNow, sentAt, Date.now());
        st.failures = 0;
        for (const m of feed.messages) st.after = Math.max(st.after, m.id);
        setMessages((prev) => mergeMessages(prev, feed.messages));
        setServerCheers((c) => Math.max(c, feed.cheers));
        setOnline(feed.online);
        setCanRead(feed.canRead);
        setOffline(false);
      } catch {
        if (st.stopped) return;
        st.failures += 1;
        setOffline(true);
      }
      if (!st.stopped)
        st.timer = setTimeout(poll, pollDelayMs(!document.hidden, st.failures));
    };
    const onVisible = () => {
      if (!document.hidden) void poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    void poll();
    return () => {
      st.stopped = true;
      clearTimeout(st.timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [api, clock]);

  // Presence heartbeat (signed in: by user id; guests: the anonymous id from localStorage).
  useEffect(() => {
    if (!api) return;
    const anonId = signedIn ? null : getAnonId();
    let stopped = false;
    const beat = async () => {
      const res = await api.heartbeat(anonId);
      if (res && !stopped) setOnline(res.online);
    };
    void beat();
    const t = setInterval(beat, HEARTBEAT_MS);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [api, signedIn]);

  // "I was here": once, when this client watched the countdown reach zero (arriving afterwards does not count).
  const saw = useRef({ pending: false, fired: false });
  useEffect(() => {
    if (secLeft === null || !api || !signedIn) return;
    if (secLeft > 0) {
      saw.current.pending = true;
      return;
    }
    if (!saw.current.pending || saw.current.fired) return;
    saw.current.fired = true;
    api.attend().catch(() => {
      saw.current.fired = false;
    });
  }, [secLeft, api, signedIn]);

  const sendMessage = useCallback(
    async (body: string): Promise<SendResult> => {
      if (!api) return { ok: false, reason: "closed" };
      const res = await api.send(body);
      if (res.ok) {
        setMessages((prev) => mergeMessages(prev, [res.message]));
        setLastSentAt(clock.get());
      } else if (res.reason === "slow_mode") {
        setLastSentAt(clock.get());
      }
      return res;
    },
    [api, clock],
  );

  const cheer = useCallback(() => {
    if (!api) return;
    setInflight((n) => n + 1);
    api
      .cheer()
      .then((res) => {
        if (res) setServerCheers((c) => Math.max(c, res.cheers));
      })
      .finally(() => setInflight((n) => n - 1));
  }, [api]);

  return {
    clock,
    secLeft,
    messages,
    cheers: serverCheers + inflight,
    online,
    canRead,
    offline,
    lastSentAt,
    sendMessage,
    cheer,
  };
}
