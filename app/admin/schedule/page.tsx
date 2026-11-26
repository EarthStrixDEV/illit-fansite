import type { Metadata } from "next";
import { ScheduleAdmin } from "@/components/admin/schedule/ScheduleAdmin";
import { requireRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { listEvents } from "@/lib/schedule/admin-queries";

export const metadata: Metadata = { title: "Schedule · Admin" };

export default async function AdminSchedulePage() {
  const user = await requireRole("editor");
  const items = await withUser(user.id, (db) => listEvents(db));
  return <ScheduleAdmin initial={items} />;
}
