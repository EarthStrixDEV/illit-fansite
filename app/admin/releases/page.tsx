import type { Metadata } from "next";
import { ReleasesAdmin } from "@/components/admin/releases/ReleasesAdmin";
import { requireRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { listReleases } from "@/lib/music/admin-queries";

export const metadata: Metadata = { title: "Releases · Admin" };

export default async function AdminReleasesPage() {
  const user = await requireRole("editor");
  const items = await withUser(user.id, (db) => listReleases(db));
  return <ReleasesAdmin initial={items} />;
}
