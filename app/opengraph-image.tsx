import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from "@/lib/seo-og";
import { getPublicSettings } from "@/lib/settings/public";
import { siteTitle } from "@/lib/seo";

export const alt = "Unofficial fan site for ILLIT";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

// The default share image for every page without its own: gradient and text only, no photos.
export default async function Image() {
  const { site_name, fandom } = await getPublicSettings();
  const name = siteTitle(site_name);
  return renderOgCard(
    {
      eyebrow: "Unofficial fan site",
      title: "ILLIT",
      subtitle: `Music, members, tour dates and fan notes for ILLIT and ${fandom.name}.`,
    },
    name,
  );
}
