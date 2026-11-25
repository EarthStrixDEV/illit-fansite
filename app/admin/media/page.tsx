import type { Metadata } from "next";
import { MediaLibrary } from "@/components/admin/media/MediaLibrary";
import { requireRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { listMedia } from "@/lib/media/queries";

export const metadata: Metadata = { title: "Media · Admin" };

export default async function AdminMediaPage() {
  const user = await requireRole("editor");
  const initial = await withUser(user.id, (db) => listMedia(db, {}));
  return <MediaLibrary initial={initial} />;
}
