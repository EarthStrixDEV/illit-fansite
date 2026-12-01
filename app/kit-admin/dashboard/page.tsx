import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { Dashboard } from "@/components/admin/dashboard/Dashboard";
import type { Dashboard as DashboardData } from "@/lib/dashboard/types";

export const metadata = {
  title: "Admin dashboard preview (dev only)",
  robots: { index: false },
};

const NOW = new Date("2026-11-29T05:00:00.000Z");
const ago = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60_000).toISOString();
const ahead = (hours: number) =>
  new Date(NOW.getTime() + hours * 3_600_000).toISOString();

const DATA: DashboardData = {
  drafts: {
    members: 0,
    albums: 1,
    posts: 3,
    events: 2,
    photos: 6,
    heroSlides: 1,
    pages: 0,
  },
  ai: {
    waiting: 2,
    last: { runDate: "2026-11-29", state: "drafted", error: null },
  },
  events: [
    {
      id: "1",
      title: "Sample Fan Meeting",
      eventType: "fanmeet",
      startsAt: ahead(30),
      timezone: "Asia/Seoul",
      timeUnknown: false,
      city: "Seoul",
      status: "published",
      isCancelled: false,
    },
    {
      id: "2",
      title: "Sample Showcase",
      eventType: "showcase",
      startsAt: ahead(96),
      timezone: "Asia/Tokyo",
      timeUnknown: true,
      city: "Tokyo",
      status: "draft",
      isCancelled: false,
    },
    {
      id: "3",
      title: "Sample Festival",
      eventType: "festival",
      startsAt: ahead(140),
      timezone: "Asia/Bangkok",
      timeUnknown: false,
      city: "Bangkok",
      status: "published",
      isCancelled: true,
    },
  ],
  activity: [
    {
      id: 5,
      action: "update",
      entity: "posts",
      label: "Sample post",
      actor: "Sample Editor",
      at: ago(4),
    },
    {
      id: 4,
      action: "insert",
      entity: "events",
      label: "Sample Showcase",
      actor: "Sample Admin",
      at: ago(95),
    },
    {
      id: 3,
      action: "insert",
      entity: "posts",
      label: "Sample AI draft",
      actor: null,
      at: ago(240),
    },
    {
      id: 2,
      action: "update",
      entity: "site_settings",
      label: "nav",
      actor: "Sample Admin",
      at: ago(60 * 30),
    },
    {
      id: 1,
      action: "delete",
      entity: "hero_slides",
      label: null,
      actor: "Sample Editor",
      at: ago(60 * 24 * 20),
    },
  ],
};

/** Dev-only preview of the dashboard with sample data and a fake user. 404 in production. */
export default function KitAdminDashboardPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AdminShell
      user={{ name: "Sample Admin", email: "admin@example.com", role: "admin" }}
    >
      <Dashboard data={DATA} role="admin" now={NOW} />
    </AdminShell>
  );
}
