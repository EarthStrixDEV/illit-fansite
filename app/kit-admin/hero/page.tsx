import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/admin/PageHeader";
import { HeroSection } from "@/components/admin/settings/HeroSection";
import type { AdminSlide } from "@/lib/hero/admin-view";

export const metadata = {
  title: "Admin hero slides preview (dev only)",
  robots: { index: false },
};

/** A flat colored rectangle as an image, so the preview needs no files and shows no real picture. */
const placeholder = (color: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="${color}"/></svg>`,
  )}`;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Sample slides, one in every state, with times relative to now. All text is placeholder text. */
function sampleSlides(now: number): AdminSlide[] {
  const at = (ms: number) => new Date(now + ms).toISOString();
  const base = {
    imageCredit: "Sample credit",
    imageLicense: "own",
    subline: "Sample subline",
    ctaLabel: null,
    ctaUrl: null,
    showFrom: null,
    showUntil: null,
  };
  return [
    {
      ...base,
      id: "00000000-0000-4000-8000-000000000001",
      imageId: "10000000-0000-4000-8000-000000000001",
      imageUrl: placeholder("#c9d3e6"),
      imageAlt: "Sample alt text",
      headline: "Sample headline, live now",
      ctaLabel: "Sample button",
      ctaUrl: "/music",
      showUntil: at(30 * DAY),
      sortOrder: 0,
      status: "published",
    },
    {
      ...base,
      id: "00000000-0000-4000-8000-000000000002",
      imageId: "10000000-0000-4000-8000-000000000002",
      imageUrl: placeholder("#e6d3c9"),
      imageAlt: "Sample alt text",
      headline: "Sample headline, scheduled",
      showFrom: at(3 * DAY),
      showUntil: at(10 * DAY),
      sortOrder: 1,
      status: "published",
    },
    {
      ...base,
      id: "00000000-0000-4000-8000-000000000003",
      imageId: "10000000-0000-4000-8000-000000000003",
      imageUrl: placeholder("#d3e6c9"),
      imageAlt: null,
      headline: null,
      subline: null,
      sortOrder: 2,
      status: "draft",
    },
    {
      ...base,
      id: "00000000-0000-4000-8000-000000000004",
      imageId: "10000000-0000-4000-8000-000000000004",
      imageUrl: placeholder("#d9d3e6"),
      imageAlt: "Sample alt text",
      headline: "Sample headline, expired",
      showFrom: at(-20 * DAY),
      showUntil: at(-2 * DAY),
      sortOrder: 3,
      status: "published",
    },
    {
      ...base,
      id: "00000000-0000-4000-8000-000000000005",
      imageId: "10000000-0000-4000-8000-000000000005",
      imageUrl: placeholder("#e6c9d3"),
      imageAlt: "Sample alt text",
      imageLicense: "todo",
      headline: "Sample headline, image license lost",
      sortOrder: 4,
      status: "published",
    },
  ];
}

/** Built once when the server loads the page: the samples are days away from every edge, so they stay in their state. */
const SAMPLES = sampleSlides(Date.now());

/**
 * Dev-only preview of the Hero slides section with a fake admin and five sample slides (one per state).
 * Saving and reordering call /api/admin/hero-slides and fail here without a session. 404 in production.
 */
export default function KitAdminHeroPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AdminShell
      user={{ name: "Sample Admin", email: "admin@example.com", role: "admin" }}
    >
      <PageHeader
        title="Settings"
        description="Preview of the Hero slides section."
      />
      <HeroSection initial={SAMPLES} />
    </AdminShell>
  );
}
