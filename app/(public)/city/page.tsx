import type { Metadata } from "next";
import { CityView } from "@/components/city/CityView";
import { getCitySpots } from "@/lib/city/public-queries";
import { getPublicSettings } from "@/lib/settings/public";

export const metadata: Metadata = {
  title: "Mini City | ILLIT Fan Site (unofficial)",
  description:
    "A 3D mini city made by fans: every building is a door to a member, a show or a post. Unofficial fan site, not affiliated with BELIFT LAB, HYBE or ILLIT.",
};

export default async function CityPage() {
  const [spots, { fandom }] = await Promise.all([
    getCitySpots(),
    getPublicSettings(),
  ]);
  return <CityView spots={spots} fandomName={fandom.name} />;
}
