import type { MemberProfile, MemberSummary } from "@/lib/members/public-types";
import { FactList } from "./FactList";
import { Gallery } from "./Gallery";
import { MemberPager } from "./MemberPager";
import { MemberTracks } from "./MemberTracks";
import { accentStyle, ProfileHero } from "./ProfileHero";
import { ProfileInfo } from "./ProfileInfo";
import { RelatedPosts } from "./RelatedPosts";

/** The whole /members/[slug] page body. Takes data through props, so the dev preview renders it with sample data. */
export function MemberProfileView({
  member,
  prev,
  next,
  basePath = "/members",
}: {
  member: MemberProfile;
  prev: MemberSummary | null;
  next: MemberSummary | null;
  basePath?: string;
}) {
  return (
    <div style={accentStyle(member.colorHex)}>
      <ProfileHero member={member} basePath={basePath} />
      <div className="mx-auto flex max-w-[1200px] flex-col gap-20 overflow-x-clip px-6 pt-10 pb-16">
        <ProfileInfo member={member} />
        <FactList facts={member.facts} name={member.stageName} />
        <Gallery photos={member.photos} name={member.stageName} />
        <MemberTracks tracks={member.tracks} name={member.stageName} />
        <RelatedPosts posts={member.posts} name={member.stageName} />
        <MemberPager prev={prev} next={next} basePath={basePath} />
      </div>
    </div>
  );
}
