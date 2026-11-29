import type { Metadata } from "next";
import { AboutView } from "@/components/about/AboutView";
import { getAbout } from "@/lib/about/public-queries";
import { pageMetadata } from "@/lib/seo";
import { getPublicSettings } from "@/lib/settings/public";
import { dayKeyInZone, KST } from "@/lib/time";

export async function generateMetadata(): Promise<Metadata> {
  const { page } = await getAbout();
  return pageMetadata({
    title: page?.title.trim() || "About",
    path: "/about",
    description:
      "About this unofficial ILLIT fan site: the group's story so far, official links, and who makes it. Not affiliated with BELIFT LAB, HYBE or ILLIT.",
  });
}

export default async function AboutPage() {
  const [data, settings] = await Promise.all([getAbout(), getPublicSettings()]);
  // The page is cached, so "today" is the day of the last render; a save revalidates it.
  return (
    <AboutView
      data={data}
      settings={settings}
      today={dayKeyInZone(new Date(), KST)}
    />
  );
}
