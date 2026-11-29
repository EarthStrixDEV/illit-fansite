import { notFound } from "next/navigation";
import { CityView } from "@/components/city/CityView";
import { sampleSpots } from "./sample-data";

export const metadata = { title: "City preview", robots: { index: false } };

/**
 * Dev-only preview of /city with sample spots (one with a model that loads, one with a broken model URL).
 * `?empty=1` shows the page as it looks with no published spot.
 */
export default async function KitCityPage({
  searchParams,
}: {
  searchParams: Promise<{ empty?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { empty } = await searchParams;
  return (
    <CityView spots={empty === "1" ? [] : sampleSpots()} fandomName="Fans" />
  );
}
