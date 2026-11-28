import type { HomeData } from "@/lib/home/types";
import { CityTeaser } from "./CityTeaser";
import { FanNotes } from "./FanNotes";
import { Hero } from "./Hero";
import { HomeCarouselSection } from "./HomeCarousel";
import { LatestReleaseCard } from "./LatestReleaseCard";
import { MeetTheMembers } from "./MeetTheMembers";
import { NextEvent } from "./NextEvent";
import { TitleTracks } from "./TitleTracks";

/**
 * The whole home page body (the layout supplies nav, footer and `<main>`). The data comes through props, so the
 * dev preview renders it with sample data. A section with nothing to show is left out; the hero and the city teaser
 * need no data and always render.
 */
export function HomeView({
  data,
  fandomName,
}: {
  data: HomeData;
  fandomName: string;
}) {
  const { latest, carousel, members, titleTracks, nextEvent, posts } = data;
  return (
    <>
      <Hero
        members={members}
        fandomName={fandomName}
        hasMusic={titleTracks.length > 0}
      />
      {/* The hero's "scroll down" target, so it exists even when there is no release to show. */}
      <div
        id="home-content"
        className={
          latest
            ? "mx-auto max-w-[1200px] scroll-mt-20 px-6 py-8"
            : "scroll-mt-20"
        }
      >
        {latest && <LatestReleaseCard album={latest} />}
      </div>
      {carousel && <HomeCarouselSection carousel={carousel} />}
      <div className="mx-auto flex max-w-[1200px] flex-col gap-[88px] px-6 pt-6 pb-[72px]">
        {members.length > 0 && <MeetTheMembers members={members} />}
        {titleTracks.length > 0 && <TitleTracks items={titleTracks} />}
        {nextEvent && <NextEvent next={nextEvent} />}
        {posts.length > 0 && <FanNotes posts={posts} />}
        <CityTeaser fandomName={fandomName} />
      </div>
    </>
  );
}
