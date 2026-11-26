import { notFound } from "next/navigation";
import { MemberProfileView } from "@/components/members/MemberProfileView";
import { neighbours } from "@/lib/members/public-view";
import { SAMPLE_MEMBERS, sampleSummaries } from "../sample-data";

export const metadata = { title: "Member preview", robots: { index: false } };

/** Dev-only preview of /members/[slug] with sample data. */
export default async function KitMemberPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { slug } = await params;
  const member = SAMPLE_MEMBERS.find((m) => m.slug === slug);
  if (!member) notFound();
  const around = neighbours(sampleSummaries(), slug);
  return (
    <MemberProfileView
      member={member}
      prev={around?.prev ?? null}
      next={around?.next ?? null}
      basePath="/kit-members"
    />
  );
}
