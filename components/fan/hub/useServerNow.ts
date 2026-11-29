"use client";

import { useMemo, useSyncExternalStore } from "react";

type Clock = {
  subscribe: (cb: () => void) => () => void;
  get: () => number;
};

/** External clock store: the server's time at render plus the browser time elapsed since the first subscriber. */
function createClock(serverNow: number): Clock {
  const st = {
    value: 0,
    skew: 0,
    timer: undefined as ReturnType<typeof setInterval> | undefined,
  };
  const subs = new Set<() => void>();
  return {
    subscribe(cb) {
      subs.add(cb);
      if (st.timer === undefined) {
        st.skew = serverNow - Date.now();
        st.value = Date.now() + st.skew;
        st.timer = setInterval(() => {
          st.value = Date.now() + st.skew;
          subs.forEach((fn) => fn());
        }, 1000);
      }
      return () => {
        subs.delete(cb);
        if (subs.size === 0 && st.timer !== undefined) {
          clearInterval(st.timer);
          st.timer = undefined;
        }
      };
    },
    get: () => st.value,
  };
}

/**
 * A clock that follows the server's time, not the visitor's (a wrong device clock must not move a countdown).
 * `serverNow` is the server's time when the page rendered; the clock advances from it by the browser's elapsed time.
 * Null until mounted, so server and client markup match. Built on useSyncExternalStore: no setState in an effect.
 */
export function useServerNow(serverNow: number): number | null {
  const clock = useMemo(() => createClock(serverNow), [serverNow]);
  const value = useSyncExternalStore(clock.subscribe, clock.get, () => 0);
  return value === 0 ? null : value;
}
