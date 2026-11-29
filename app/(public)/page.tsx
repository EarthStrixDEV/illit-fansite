import type { Metadata } from "next";
import { HomeView } from "@/components/home/HomeView";
import { getHome } from "@/lib/home/queries";
import { pageMetadata } from "@/lib/seo";
import { getPublicSettings } from "@/lib/settings/public";

export async function generateMetadata(): Promise<Metadata> {
  const { fandom } = await getPublicSettings();
  return pageMetadata({
    title: null,
    path: "/",
    description: `Unofficial fan site for ILLIT and ${fandom.name}: music, members, tour dates and fan notes. Not affiliated with BELIFT LAB.`,
  });
}

export default async function Home() {
  const [data, { fandom }] = await Promise.all([
    getHome(),
    getPublicSettings(),
  ]);
  return <HomeView data={data} fandomName={fandom.name} />;
}
