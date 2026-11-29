import { Dashboard } from "@/components/admin/dashboard/Dashboard";
import { requireRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { loadDashboard } from "@/lib/dashboard/queries";

export default async function AdminDashboardPage() {
  const user = await requireRole("editor");
  const now = new Date();
  const data = await withUser(user.id, (db) => loadDashboard(db, now));
  return (
    <Dashboard
      data={data}
      role={user.role === "admin" ? "admin" : "editor"}
      now={now}
    />
  );
}
