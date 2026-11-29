// Generic sample data for the /kit-fan preview. Names, dates and colors are made up: nothing here is real content.
import type {
  HubCountdown,
  HubEra,
  HubMember,
  HubViewer,
} from "@/lib/fan/hub-types";
import { anniversaryCountdown } from "@/lib/fan/hub-view";

const COLORS = ["#FFB3D1", "#B8C8FF", "#FFD9A8", "#A8EBD9", "#E0C4FF"];

export const sampleMembers = (): HubMember[] =>
  COLORS.map((color, i) => ({
    id: `00000000-0000-4000-8000-00000000000${i + 1}`,
    name: `Sample member ${i + 1}`,
    nameNative: null,
    color,
    photo: null,
  }));

const ERA_COLORS: [string, string][] = [
  ["#FFE3EE", "#FF8CC0"],
  ["#FFE3EE", "#B8C8FF"],
  ["#FFF6C2", "#FFE66D"],
  ["#DCE6FF", "#4D7CFF"],
  ["#DDF7F1", "#8BE8D4"],
];

export const sampleEras = (): HubEra[] =>
  ERA_COLORS.map(([from, to], i) => ({
    id: `00000000-0000-4000-9000-00000000000${i + 1}`,
    title: `Sample release ${i + 1}`,
    sub: `Mini album · Jan ${i + 1}, 202${i + 3}`,
    from,
    to,
  }));

const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

/** A comeback 12 days out with teasers at different stages: two open, two still locked. */
export function sampleCountdown(nowMs: number, hasRoom: boolean): HubCountdown {
  return {
    id: "00000000-0000-4000-a000-000000000001",
    title: "Sample comeback",
    kind: "comeback",
    targetAt: iso(nowMs + 12 * 24 * HOUR + 3 * HOUR),
    hasRoom,
    teasers: [
      { label: "Teaser 1", unlockAt: iso(nowMs - 48 * HOUR), image: null },
      { label: "Concept", unlockAt: iso(nowMs - HOUR), image: null },
      { label: "MV teaser", unlockAt: iso(nowMs + 4 * 24 * HOUR), image: null },
      { label: "Release", unlockAt: iso(nowMs + 12 * 24 * HOUR), image: null },
    ],
  };
}

export const sampleFallback = (nowMs: number) =>
  anniversaryCountdown("2024-03-25", "Fans", new Date(nowMs));

export type PreviewOptions = {
  viewer: HubViewer;
  /** "published": a countdown row · "fallback": the anniversary · "none": nothing at all. */
  countdown: "published" | "fallback" | "none";
  empty: boolean;
  /** The live room exists for the published countdown. */
  room: boolean;
  /** The save call fails once, to show the error states. */
  failSave: boolean;
};
