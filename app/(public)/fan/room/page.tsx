import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { RoomView } from "@/components/fan/room/RoomView";
import { withUser } from "@/lib/db/client";
import { requireFanUser } from "@/lib/fan/session";
import { readMyRoom, type MyRoom } from "@/lib/fan/room-queries";
import { getPublicSettings } from "@/lib/settings/public";
import { EmptyState } from "@/components/ui/EmptyState";

export async function generateMetadata(): Promise<Metadata> {
  // Fan Club pages are login-gated, so search engines get nothing from them.
  return pageMetadata({
    title: "My room",
    path: "/fan/room",
    description:
      "Your own room in the GLLIT fan club, furnished with items you earned. Unofficial fan site, not affiliated with BELIFT LAB, HYBE or ILLIT.",
    noindex: true,
  });
}

// Personal page: it reads the signed-in fan's own rows on every request.
export const dynamic = "force-dynamic";

export default async function FanRoomPage() {
  const user = await requireFanUser("/fan/room");
  const { fandom } = await getPublicSettings();

  let room: MyRoom;
  try {
    room = await withUser(user.id, (db) => readMyRoom(db, user.id));
  } catch (e) {
    console.error("fan room read failed:", e);
    return (
      <div className="mx-auto max-w-[1200px] px-6 pt-12 pb-20">
        <EmptyState>
          Your room is not available right now. Try again in a moment.
        </EmptyState>
      </div>
    );
  }

  return (
    <RoomView room={room} fandomName={fandom.name} fallbackName={user.name} />
  );
}
