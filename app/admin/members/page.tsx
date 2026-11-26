import type { Metadata } from "next";
import { MembersAdmin } from "@/components/admin/members/MembersAdmin";
import { requireRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { listMembers } from "@/lib/members/admin-queries";

export const metadata: Metadata = { title: "Members · Admin" };

export default async function AdminMembersPage() {
  const user = await requireRole("editor");
  const items = await withUser(user.id, (db) => listMembers(db));
  return <MembersAdmin initial={items} />;
}
