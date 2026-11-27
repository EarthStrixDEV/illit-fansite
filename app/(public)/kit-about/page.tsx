import { notFound } from "next/navigation";
import { AboutView } from "@/components/about/AboutView";
import {
  emptyAbout,
  sampleAbout,
  SAMPLE_SETTINGS,
  SAMPLE_TODAY,
} from "./sample-data";

export const metadata = { title: "About preview", robots: { index: false } };

/**
 * Dev-only preview of /about with sample data.
 * `?empty=1` shows the page as it looks with nothing published: no About page, no releases or events, no links.
 */
export default async function KitAboutPage({
  searchParams,
}: {
  searchParams: Promise<{ empty?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { empty } = await searchParams;
  const isEmpty = empty === "1";
  return (
    <AboutView
      data={isEmpty ? emptyAbout() : sampleAbout()}
      settings={
        isEmpty ? { ...SAMPLE_SETTINGS, social_links: [] } : SAMPLE_SETTINGS
      }
      today={SAMPLE_TODAY}
    />
  );
}
