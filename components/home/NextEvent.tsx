import { LinkButton } from "@/components/ui/Button";
import { NextUp } from "@/components/schedule/NextUp";
import type { HomeData } from "@/lib/home/types";

/** The butter "next up" strip with the live countdown (Korea and Thailand times) and a link to /schedule. */
export function NextEvent({
  next,
}: {
  next: NonNullable<HomeData["nextEvent"]>;
}) {
  return (
    <div className="flex flex-col items-end gap-3">
      <div className="w-full">
        <NextUp next={next} />
      </div>
      <LinkButton href="/schedule" variant="secondary">
        Full schedule
      </LinkButton>
    </div>
  );
}
