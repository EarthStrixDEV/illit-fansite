import { Star } from "@/components/ui/icons";
import type { MemberSummary } from "@/lib/members/public-types";
import { allPositions } from "@/lib/members/public-view";
import { MemberGrid } from "./MemberGrid";

/** The whole /members page body. Takes data through props, so the dev preview renders it with sample data. */
export function MembersListView({
  members,
  basePath = "/members",
}: {
  members: MemberSummary[];
  basePath?: string;
}) {
  const hasPositions = allPositions(members).length > 0;
  return (
    <>
      <section className="dot-grid relative overflow-hidden px-6 pt-14 pb-10">
        <Star
          size={90}
          fill="#FFE66D"
          className="absolute top-6 right-[7%] motion-safe:animate-[spin_14s_linear_infinite]"
        />
        <div className="relative mx-auto flex max-w-[1200px] flex-col gap-3">
          <h1 className="font-display text-[clamp(48px,7vw,88px)] leading-[0.95] font-black tracking-[-0.03em]">
            Meet{" "}
            <span className="inline-block -rotate-2 rounded-2xl bg-pop px-3.5 text-[#1e1b3a]">
              ILLIT
            </span>
          </h1>
          <p className="max-w-[56ch] text-[17px] leading-relaxed text-muted">
            Hover a card for a fun fact, open it for the full profile.
          </p>
        </div>
      </section>
      <div className="mx-auto max-w-[1200px] px-6 pt-2 pb-20">
        <MemberGrid members={members} basePath={basePath} />
        <p className="mt-7 text-[13px] text-muted">
          Card colors are fan-picked, not official.
          {hasPositions
            ? ""
            : " Positions appear here once an official profile lists them."}
        </p>
      </div>
    </>
  );
}
