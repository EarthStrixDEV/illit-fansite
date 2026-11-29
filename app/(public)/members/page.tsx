import type { Metadata } from "next";
import { MembersListView } from "@/components/members/MembersListView";
import { getMemberList } from "@/lib/members/public-queries";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: "Members",
    path: "/members",
    description:
      "Meet the members of ILLIT: profiles, facts with sources, photos and songs. An unofficial fan site.",
  });
}

export default async function MembersPage() {
  const members = await getMemberList();
  return <MembersListView members={members} />;
}
