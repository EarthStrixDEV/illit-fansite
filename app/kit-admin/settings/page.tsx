import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/admin/PageHeader";
import { AiSection } from "@/components/admin/settings/AiSection";
import { FandomSection } from "@/components/admin/settings/FandomSection";
import { GeneralSection } from "@/components/admin/settings/GeneralSection";
import { HeroSection } from "@/components/admin/settings/HeroSection";
import { NavigationSection } from "@/components/admin/settings/NavigationSection";
import { PagesSection } from "@/components/admin/settings/PagesSection";
import { PhotosSection } from "@/components/admin/settings/PhotosSection";
import { SocialSection } from "@/components/admin/settings/SocialSection";
import { UsersSection } from "@/components/admin/settings/UsersSection";

export const metadata = {
  title: "Admin settings preview (dev only)",
  robots: { index: false },
};

/**
 * Dev-only preview of the Settings screen with a fake admin and no sign-in check. The sections load from
 * /api/admin/settings, so a Playwright test mocks that route. 404 in production.
 */
export default function KitAdminSettingsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AdminShell
      user={{ name: "Sample Admin", email: "admin@example.com", role: "admin" }}
    >
      <PageHeader
        title="Settings"
        description="Site-wide settings. Nothing changes on the live site until you save a section."
      />
      <GeneralSection />
      <NavigationSection />
      <SocialSection />
      <FandomSection />
      <PhotosSection />
      <AiSection />
      <HeroSection />
      <PagesSection />
      <UsersSection />
    </AdminShell>
  );
}
