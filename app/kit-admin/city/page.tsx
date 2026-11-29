import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/admin/PageHeader";
import { CitySection } from "@/components/admin/settings/CitySection";
import type { AdminSpot, AdminSpotList } from "@/lib/city/admin-view";

export const metadata = {
  title: "Admin city preview (dev only)",
  robots: { index: false },
};

const id = (n: number) =>
  `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

const MEMBER = id(21);
const MEMBER_DRAFT = id(22);
const EVENT = id(31);
const POST = id(41);
const MODEL = id(51);
const MODEL_NO_LICENSE = id(52);

const base = {
  description: null,
  posZ: 0,
  scale: 1,
  colorHex: null,
  modelId: null,
  model: null,
  linkType: null,
  linkId: null,
  linkUrl: null,
} satisfies Partial<AdminSpot>;

/** Neutral sample spots: a plain draft, a published landmark with a model, a member house, and two that need attention. */
const SAMPLES: AdminSpotList = {
  items: [
    {
      ...base,
      id: id(1),
      name: "Sample Plaza",
      description: "Sample description of a landmark in the middle.",
      posX: 5,
      posY: 5,
      scale: 1.5,
      colorHex: "#B8C8FF",
      modelId: MODEL,
      model: {
        id: MODEL,
        name: "sample-tower.glb",
        credit: "Sample Studio",
        license: "own",
      },
      linkType: "url",
      linkUrl: "/music",
      status: "published",
    },
    {
      ...base,
      id: id(2),
      name: "Sample House A",
      posX: 2.5,
      posY: 3,
      linkType: "member",
      linkId: MEMBER,
      status: "published",
    },
    {
      ...base,
      id: id(3),
      name: "Sample House B",
      posX: 8,
      posY: 2,
      posZ: 1.2,
      colorHex: "#FFC8D8",
      linkType: "member",
      linkId: MEMBER_DRAFT,
      status: "published",
    },
    {
      ...base,
      id: id(4),
      name: "Sample Stage",
      posX: 7,
      posY: 7.5,
      linkType: "event",
      linkId: EVENT,
      status: "draft",
    },
    {
      ...base,
      id: id(5),
      name: "Sample Library",
      posX: 1.5,
      posY: 8,
      scale: 2,
      modelId: MODEL_NO_LICENSE,
      model: {
        id: MODEL_NO_LICENSE,
        name: "sample-library.glb",
        credit: "Unknown",
        license: "todo",
      },
      linkType: "post",
      linkId: POST,
      status: "published",
    },
  ],
  options: {
    members: [
      {
        id: MEMBER,
        name: "Sample Member One",
        color: "#B8C8FF",
        status: "published",
      },
      {
        id: MEMBER_DRAFT,
        name: "Sample Member Two",
        color: "#FFC8D8",
        status: "draft",
      },
    ],
    events: [
      {
        id: EVENT,
        title: "Sample Event",
        startsAt: "2030-01-15T10:00:00.000Z",
        status: "published",
      },
    ],
    posts: [{ id: POST, title: "Sample Post", status: "draft" }],
    models: [
      {
        id: MODEL,
        name: "sample-tower.glb",
        credit: "Sample Studio",
        license: "own",
      },
      {
        id: id(53),
        name: "sample-bench.glb",
        credit: "Sample Studio",
        license: "licensed",
      },
    ],
  },
};

/**
 * Dev-only preview of the City section with a fake admin and five sample spots (published, draft, a hidden link and
 * a model without a license). Saving and deleting call /api/admin/city/spots and fail here without a session.
 * 404 in production.
 */
export default function KitAdminCityPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AdminShell
      user={{ name: "Sample Admin", email: "admin@example.com", role: "admin" }}
    >
      <PageHeader title="Settings" description="Preview of the City section." />
      <CitySection initial={SAMPLES} />
    </AdminShell>
  );
}
