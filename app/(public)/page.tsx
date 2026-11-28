import type { Metadata } from "next";
import { HomeView } from "@/components/home/HomeView";
import { getHome } from "@/lib/home/queries";
import { homeTitle } from "@/lib/home/view";
import { getPublicSettings } from "@/lib/settings/public";

export async function generateMetadata(): Promise<Metadata> {
  const { site_name, fandom } = await getPublicSettings();
  return {
    title: { absolute: homeTitle(site_name) },
    description: `Unofficial fan site for ILLIT and ${fandom.name}: music, members, tour dates and fan notes. Not affiliated with BELIFT LAB.`,
  };
}

export default async function Home() {
  const [data, { fandom }] = await Promise.all([
    getHome(),
    getPublicSettings(),
  ]);
  return <HomeView data={data} fandomName={fandom.name} />;
}
