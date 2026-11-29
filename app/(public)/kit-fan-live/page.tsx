import { notFound } from "next/navigation";
import { PreviewRoom } from "./PreviewRoom";
import type { PreviewOptions } from "./sample-data";

export const metadata = {
  title: "Waiting room preview",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const int = (
  v: string | undefined,
  fallback: number,
  min: number,
  max: number,
) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

function nowMs(): number {
  return Date.now();
}

/**
 * Dev-only preview of /fan/live/[countdownId] on a sample server (no database, no sign-in).
 * `?guest=1` watches signed out, `?room=none` has no waiting room yet, `?state=before|open|closed` moves the room window,
 * `?t=<seconds>` sets the time left (default 40, so the flood is a few seconds away), `?slow=<seconds>` sets slow mode.
 */
export default async function KitFanLivePage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const p = await searchParams;
  const state = one(p.state);
  const options: PreviewOptions = {
    guest: one(p.guest) === "1",
    noRoom: one(p.room) === "none",
    state: state === "before" || state === "closed" ? state : "open",
    secondsToGo: int(one(p.t), 40, 0, 360_000),
    slowModeSec: int(one(p.slow), 5, 0, 60),
  };
  return <PreviewRoom options={options} serverNow={nowMs()} />;
}
