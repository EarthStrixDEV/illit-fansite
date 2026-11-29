import { getMemberProfile } from "@/lib/members/public-queries";
import { isMemberSlug, safeColor } from "@/lib/members/public-view";
import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from "@/lib/seo-og";
import { siteTitle } from "@/lib/seo";
import { getPublicSettings } from "@/lib/settings/public";

export const alt = "ILLIT member profile";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

// Member color and stage name on a white card: no photo, so nothing here needs a license.
export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [member, { site_name }] = await Promise.all([
    isMemberSlug(slug) ? getMemberProfile(slug) : null,
    getPublicSettings(),
  ]);
  return renderOgCard(
    {
      eyebrow: "ILLIT member",
      title: member?.stageName ?? "ILLIT",
      subtitle: member
        ? "Profile, facts with sources, photos and songs."
        : null,
      from: member ? safeColor(member.colorHex) : null,
    },
    siteTitle(site_name),
  );
}
