import { notFound } from "next/navigation";
import { HomeView } from "@/components/home/HomeView";
import { sampleHome } from "./sample-data";

export const metadata = { title: "Home preview", robots: { index: false } };

/**
 * Dev-only preview of / with sample data. `?carousel=hero|eras|none` picks the carousel (default `eras`, the fallback
 * used when no hero slide is live); `?empty=1` shows the page with no content at all.
 */
export default async function KitHomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const carousel =
    params.carousel === "hero" || params.carousel === "none"
      ? params.carousel
      : "eras";
  return (
    <HomeView
      data={sampleHome({ empty: params.empty === "1", carousel })}
      fandomName="Fans"
    />
  );
}
