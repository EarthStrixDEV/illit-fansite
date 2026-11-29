import { notFound } from "next/navigation";
import {
  WrappedEmpty,
  WrappedFrame,
} from "@/components/fan/wrapped/WrappedFrame";
import { WrappedStory } from "@/components/fan/wrapped/WrappedStory";
import { Chip } from "@/components/ui/Chip";
import { buildSlides, shareText } from "@/lib/fan/wrapped";
import { sampleWrapped } from "./sample-data";

export const metadata = { title: "Wrapped preview", robots: { index: false } };

/**
 * Dev-only preview of /fan/wrapped/[year] with neutral sample data and no database.
 * `?size=small` is a new fan (intro and days only), `?empty=1` is the "not ready yet" state.
 */
export default async function KitFanWrappedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const data = sampleWrapped(params.size === "small" ? "small" : "full");

  return (
    <WrappedFrame year={data.year} fandomName={data.fandomName}>
      <Chip tone="ink" className="wr-sample">
        sample data
      </Chip>
      {params.empty === "1" ? (
        <WrappedEmpty
          fandomName={data.fandomName}
          title="Your Wrapped is not ready yet"
        >
          It is built once a year, on Dec 1, from everything you did on this
          site that year. If you have been active, check back then.
        </WrappedEmpty>
      ) : (
        <WrappedStory
          year={data.year}
          fandomName={data.fandomName}
          nickname={data.nickname}
          slides={buildSlides(data)}
          fandom={data.fandom}
          tweet={shareText(data)}
        />
      )}
    </WrappedFrame>
  );
}
