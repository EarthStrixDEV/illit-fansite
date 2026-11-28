import { TiltCard } from "@/components/ui/TiltCard";
import type { HomeMember } from "@/lib/home/types";
import { memberDetails, membersHeading } from "@/lib/home/view";
import "@/styles/home.css";
import { SectionHeader } from "./SectionHeader";

/** The photocard row: tilt and flip (shared TiltCard), the licensed photo or the member color, and the photo credit under each card. */
export function MeetTheMembers({ members }: { members: HomeMember[] }) {
  return (
    <section aria-labelledby="home-members-heading">
      <SectionHeader
        id="home-members-heading"
        title={membersHeading(members.length)}
        href="/members"
        linkLabel="All members"
      />
      <ul className="home-pcgrid m-0 list-none">
        {members.map((m) => (
          <li key={m.slug} className="flex min-w-0 flex-col gap-2">
            <TiltCard
              name={m.stageName}
              nativeName={m.nameNative ?? undefined}
              color={m.colorHex}
              image={
                m.avatar ? { src: m.avatar.url, alt: m.avatar.alt } : undefined
              }
              details={memberDetails(m)}
            />
            {m.avatar && (
              <p className="m-0 truncate text-xs text-muted">
                Photo: {m.avatar.credit}
              </p>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-4 mb-0 text-[13px] text-muted">
        Tilt with your mouse, click to flip. Card colors are fan-picked, not
        official.
      </p>
    </section>
  );
}
