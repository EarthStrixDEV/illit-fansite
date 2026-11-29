import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MemberProfileView } from "@/components/members/MemberProfileView";
import {
  getMemberList,
  getMemberProfile,
  listMemberSlugs,
} from "@/lib/members/public-queries";
import { isMemberSlug, neighbours } from "@/lib/members/public-view";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

// A member published after the build is rendered on its first request, then cached like the rest.
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listMemberSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const member = isMemberSlug(slug) ? await getMemberProfile(slug) : null;
  if (!member)
    return pageMetadata({
      title: "Member not found",
      path: "/members",
      description: "This member page does not exist.",
      noindex: true,
    });
  const name = member.nameNative
    ? `${member.stageName} (${member.nameNative})`
    : member.stageName;
  return pageMetadata({
    title: member.stageName,
    path: `/members/${slug}`,
    // The generated card next to this page (opengraph-image.tsx): the member's color and name, no photo.
    image: "file",
    description: `${name} of ILLIT: profile, facts with sources, photos and songs. An unofficial fan site.`,
  });
}

export default async function MemberPage({ params }: Props) {
  const { slug } = await params;
  if (!isMemberSlug(slug)) notFound();
  const [member, list] = await Promise.all([
    getMemberProfile(slug),
    getMemberList(),
  ]);
  if (!member) notFound();
  const around = neighbours(list, slug);
  return (
    <MemberProfileView
      member={member}
      prev={around?.prev ?? null}
      next={around?.next ?? null}
    />
  );
}
