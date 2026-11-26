import type { Metadata } from "next";
import { MembersListView } from "@/components/members/MembersListView";
import { getMemberList } from "@/lib/members/public-queries";

export const metadata: Metadata = {
  title: "Members | ILLIT Fan Site (unofficial)",
  description:
    "Meet the members of ILLIT: profiles, facts with sources, photos and songs. An unofficial fan site.",
};

export default async function MembersPage() {
  const members = await getMemberList();
  return <MembersListView members={members} />;
}
