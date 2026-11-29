import Link from "next/link";
import type { MyRoom } from "@/lib/fan/room-queries";
import { RoomStudio } from "./RoomStudio";

/**
 * The whole /fan/room page body. Data comes through props, so the dev preview renders it with sample items.
 * `preview` keeps item changes local (no API call).
 */
export function RoomView({
  room,
  fandomName,
  fallbackName,
  preview = false,
}: {
  room: MyRoom;
  fandomName: string;
  /** Used when the fan has no nickname yet (the sign-in display name). */
  fallbackName: string | null;
  preview?: boolean;
}) {
  const owner = room.nickname ?? fallbackName;
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-7 px-6 pt-12 pb-20">
      <header className="flex flex-col gap-2">
        <Link
          href="/fan"
          className="inline-flex min-h-11 w-fit items-center rounded-lg text-sm font-semibold text-pop-ink hover:underline"
        >
          ← {fandomName} hub
        </Link>
        <span className="text-[11px] font-semibold tracking-[0.08em] text-pop-ink uppercase">
          Space · my room
        </span>
        <h1 className="font-display text-[clamp(32px,6vw,48px)] leading-[1.05] font-semibold tracking-[-0.02em] text-balance [overflow-wrap:anywhere]">
          {owner ? `${owner}’s room` : "My room"}
        </h1>
        <p className="max-w-[62ch] text-[15px] leading-relaxed text-muted">
          Everything here was earned: logins, live rooms, your binder. Nothing
          is bought. Pick an item to put it in the room or back in the
          inventory.
        </p>
      </header>
      <RoomStudio
        initialItems={room.items}
        totals={room.totals}
        preview={preview}
      />
    </div>
  );
}
