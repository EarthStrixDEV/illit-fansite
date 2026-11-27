import { Markdown } from "@/components/ui/Markdown";
import type { AboutData } from "@/lib/about/public-types";
import { buildTimeline, groupInfoCards } from "@/lib/about/public-view";
import type { PublicSettings } from "@/lib/settings/public";
import { AboutHero } from "./AboutHero";
import { AboutSite } from "./AboutSite";
import { Disclaimer } from "./Disclaimer";
import { GroupInfo } from "./GroupInfo";
import { OfficialLinks } from "./OfficialLinks";
import { StoryTimeline } from "./StoryTimeline";

export type AboutSettings = Pick<
  PublicSettings,
  "site_name" | "social_links" | "fandom" | "footer"
>;

/**
 * The whole /about page body. Data comes through props, so the dev preview renders it with sample data.
 * `today` is a Korea day (`YYYY-MM-DD`): it decides which release counts as the latest one.
 */
export function AboutView({
  data,
  settings,
  today,
}: {
  data: AboutData;
  settings: AboutSettings;
  today: string;
}) {
  const { page } = data;
  const cards = groupInfoCards({
    fandom: settings.fandom,
    memberCount: data.memberCount,
    releases: data.releases,
    today,
  });
  const timeline = buildTimeline(data.releases, data.events);
  const body = page?.bodyMd.trim();

  return (
    <>
      <AboutHero
        title={page?.title.trim() || settings.site_name}
        missingPage={!page}
      />
      <div className="mx-auto flex max-w-[1200px] flex-col gap-14 px-6 pt-6 pb-[72px] sm:gap-[72px]">
        {body && (
          <article className="mx-auto w-full max-w-[780px] rounded-[22px] bg-surface p-6 shadow-sticker sm:p-9">
            <Markdown className="[&>:first-child]:mt-0 [&>:last-child]:mb-0">
              {body}
            </Markdown>
          </article>
        )}
        <GroupInfo cards={cards} />
        <StoryTimeline items={timeline} />
        <OfficialLinks links={settings.social_links} />
        <AboutSite />
        <Disclaimer text={settings.footer.text} />
      </div>
    </>
  );
}
