import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { notFound } from "next/navigation";
import {
  WrappedFrame,
  WrappedEmpty,
} from "@/components/fan/wrapped/WrappedFrame";
import { WrappedStory } from "@/components/fan/wrapped/WrappedStory";
import { requireFanUser } from "@/lib/fan/session";
import {
  buildSlides,
  currentWrappedYear,
  parseYear,
  shareText,
  type WrappedData,
} from "@/lib/fan/wrapped";
import { getWrappedSnapshot } from "@/lib/fan/wrapped-read";
import { getPublicSettings } from "@/lib/settings/public";

export async function generateMetadata(): Promise<Metadata> {
  // Fan Club pages are login-gated, so search engines get nothing from them.
  return pageMetadata({
    title: "Wrapped",
    path: "/fan/wrapped",
    description:
      "Your year as a fan, told as a short story. An unofficial fan site.",
    noindex: true,
  });
}
// Personal and time dependent: rendered per request.
export const dynamic = "force-dynamic";

export default async function WrappedPage({
  params,
}: {
  params: Promise<{ year: string }>;
}) {
  const currentYear = currentWrappedYear();
  const raw = (await params).year;
  const year = parseYear(raw, currentYear);
  if (year === null) notFound();

  const user = await requireFanUser(`/fan/wrapped/${year}`);
  const { fandom } = await getPublicSettings();

  let data: WrappedData | null = null;
  let failed = false;
  try {
    data = await getWrappedSnapshot(user.id, year);
  } catch (e) {
    failed = true;
    console.error("fan wrapped: could not load the snapshot", e);
  }

  // The snapshot's own name wins: the images were rendered with it.
  const fandomName = data?.fandomName ?? fandom.name;
  return (
    <WrappedFrame year={year} fandomName={fandomName}>
      {data ? (
        <WrappedStory
          year={year}
          fandomName={fandomName}
          nickname={data.nickname}
          slides={buildSlides(data)}
          fandom={data.fandom}
          tweet={shareText(data)}
          imageHref={(i) => `/api/fan/wrapped/${year}/image/${i}`}
        />
      ) : failed ? (
        <WrappedEmpty
          fandomName={fandomName}
          title="Wrapped is unavailable right now"
        >
          We could not load your Wrapped. Please try again in a little while.
        </WrappedEmpty>
      ) : year === currentYear ? (
        <WrappedEmpty
          fandomName={fandomName}
          title="Your Wrapped is not ready yet"
        >
          It is built once a year, on Dec 1, from everything you did on this
          site that year. If you have been active, check back then.
        </WrappedEmpty>
      ) : (
        <WrappedEmpty fandomName={fandomName} title={`No Wrapped for ${year}`}>
          Nothing was logged for you in {year}, so there is nothing to show.
        </WrappedEmpty>
      )}
    </WrappedFrame>
  );
}
