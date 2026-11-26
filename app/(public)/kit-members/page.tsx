import { notFound } from "next/navigation";
import { MembersListView } from "@/components/members/MembersListView";
import { sampleSummaries } from "./sample-data";

export const metadata = { title: "Members preview", robots: { index: false } };

/** Dev-only preview of /members with sample data. Add ?positions=1 to try the position filter. */
export default async function KitMembersPage({
  searchParams,
}: {
  searchParams: Promise<{ positions?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { positions } = await searchParams;
  return (
    <MembersListView
      members={sampleSummaries(positions === "1")}
      basePath="/kit-members"
    />
  );
}
