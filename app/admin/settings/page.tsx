import type { Metadata } from "next";
import { AiSection } from "@/components/admin/settings/AiSection";
import { CitySection } from "@/components/admin/settings/CitySection";
import { FanSection } from "@/components/admin/settings/FanSection";
import { FandomSection } from "@/components/admin/settings/FandomSection";
import { GameSection } from "@/components/admin/settings/GameSection";
import { GeneralSection } from "@/components/admin/settings/GeneralSection";
import { HeroSection } from "@/components/admin/settings/HeroSection";
import { NavigationSection } from "@/components/admin/settings/NavigationSection";
import { PagesSection } from "@/components/admin/settings/PagesSection";
import { PhotosSection } from "@/components/admin/settings/PhotosSection";
import { SocialSection } from "@/components/admin/settings/SocialSection";
import { UsersSection } from "@/components/admin/settings/UsersSection";
import { PageHeader } from "@/components/admin/PageHeader";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Settings · Admin" };

/** Admin only. Each section loads and saves its own data, so the sections are independent. */
export default async function AdminSettingsPage() {
  await requireRole("admin");
  return (
    <>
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
      <GameSection />
      <CitySection />
      <FanSection />
      <PagesSection />
      <UsersSection />
    </>
  );
}
