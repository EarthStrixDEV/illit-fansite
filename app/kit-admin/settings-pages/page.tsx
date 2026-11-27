import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/admin/PageHeader";
import { PagesSection } from "@/components/admin/settings/PagesSection";
import { UsersSection } from "@/components/admin/settings/UsersSection";

export const metadata = {
  title: "Admin settings: pages and users preview (dev only)",
  robots: { index: false },
};

/**
 * Dev-only preview of the Pages and Users & roles sections with a fake user. 404 in production.
 * The sections load from /api/admin/pages and /api/admin/users, so a browser test answers those with page.route.
 */
export default function KitAdminSettingsPagesPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AdminShell
      user={{ name: "Sample Admin", email: "admin@example.com", role: "admin" }}
    >
      <PageHeader
        title="Settings"
        description="Preview of the Pages and Users & roles sections."
      />
      <PagesSection />
      <UsersSection />
    </AdminShell>
  );
}
