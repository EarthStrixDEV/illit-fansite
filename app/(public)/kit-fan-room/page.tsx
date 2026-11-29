import { notFound } from "next/navigation";
import { RoomView } from "@/components/fan/room/RoomView";
import type { MyRoom } from "@/lib/fan/room-queries";
import type { RoomItem } from "@/lib/fan/room-rules";

export const metadata = { title: "Fan room preview", robots: { index: false } };

type Sample = Omit<
  RoomItem,
  "id" | "modelUrl" | "unlocked" | "placed" | "placement"
> &
  Partial<Pick<RoomItem, "unlocked" | "placed" | "placement">>;

const SAMPLES: Sample[] = [
  {
    slug: "welcome-rug",
    name: "Welcome rug",
    rule: { kind: "login", count: 1 },
    unlocked: true,
    placed: true,
    placement: { x: 0, y: 0, z: 0.3, rot: 0 },
  },
  {
    slug: "desk-lamp",
    name: "Desk lamp",
    rule: { kind: "login", count: 3 },
    unlocked: true,
    placed: true,
    placement: { x: -2.3, y: 0, z: -2.3, rot: 0 },
  },
  {
    slug: "card-shelf",
    name: "Card shelf",
    rule: { kind: "card", count: 3 },
    unlocked: true,
    placed: true,
    placement: { x: 0.8, y: 1, z: -2.7, rot: 0 },
  },
  {
    slug: "light-stick-stand",
    name: "Light stick stand",
    rule: { kind: "live_attend", count: 1 },
    unlocked: true,
  },
  {
    slug: "poster-wall",
    name: "Poster wall",
    rule: { kind: "card", count: 8 },
  },
  {
    slug: "reading-nook",
    name: "Reading nook",
    rule: { kind: "login", count: 7 },
  },
];

/** Neutral sample room: three placed items, one in the inventory, two locked. */
function sampleRoom(): MyRoom {
  return {
    nickname: "Sample Fan",
    items: SAMPLES.map((s, i) => ({
      id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      modelUrl: null,
      unlocked: false,
      placed: false,
      placement: null,
      ...s,
    })),
    totals: { login: 4, card: 5 },
  };
}

/**
 * Dev-only preview of /fan/room with sample items; changes stay in the page (no sign-in, no API).
 * `?empty=1` shows a fan with nothing published or unlocked.
 */
export default async function KitFanRoomPage({
  searchParams,
}: {
  searchParams: Promise<{ empty?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { empty } = await searchParams;
  const room: MyRoom =
    empty === "1" ? { nickname: null, items: [], totals: {} } : sampleRoom();
  return <RoomView room={room} fandomName="GLLIT" fallbackName="Fan" preview />;
}
